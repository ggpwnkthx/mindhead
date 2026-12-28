"""One connection per command, in the workspace's network namespace."""
import fcntl
import os
import select
import signal
import socket
import subprocess
import sys
import time

ADDRESS = b"\0mindhead.vm"
TOOLS = {"qemu-system-x86_64", "qemu-system-aarch64", "qemu-system-i386",
         "qemu-system-arm", "qemu-img", "qemu-io", "qemu-nbd", "genisoimage"}


def run(conn):
    # One SOCK_SEQPACKET message: cwd and argv, NUL separated, plus stdio.
    packet, streams, flags, _ = socket.recv_fds(conn, 256 * 1024, 3)
    if len(streams) != 3 or flags & (socket.MSG_TRUNC | socket.MSG_CTRUNC):
        return 126
    cwd, tool, *args = os.fsdecode(packet).split("\0")
    if tool not in TOOLS:
        return 126
    try:
        child = subprocess.Popen(["/usr/bin/" + tool, *args], cwd=cwd,
                                 stdin=streams[0], stdout=streams[1], stderr=streams[2])
    except OSError as error:
        os.write(streams[2], f"{tool}: {error} (only /workspace is shared)\n".encode())
        return 127
    for fd in streams:
        os.close(fd)
    with child:
        while child.poll() is None:
            if conn in select.select([conn], [], [], 0.1)[0]:
                sig = conn.recv(1)
                if not sig:
                    child.terminate()
                    try:
                        child.wait(3)
                    except subprocess.TimeoutExpired:
                        child.kill()
                    break
                if sig[0] in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP, signal.SIGQUIT):
                    child.send_signal(sig[0])
        code = child.wait()
        return code if code >= 0 else 128 - code


def serve():
    listener = socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET)
    listener.bind(ADDRESS)
    listener.listen()
    open("/tmp/ready", "w").close()
    signal.signal(signal.SIGCHLD, signal.SIG_IGN)
    while True:
        with listener.accept()[0] as conn:
            if os.fork() == 0:
                listener.close()
                signal.signal(signal.SIGCHLD, signal.SIG_DFL)
                conn.send(bytes([run(conn)]))
                return


if len(sys.argv) == 1:
    serve()
else:
    for _ in range(100):
        if os.path.exists("/tmp/ready"):
            break
        time.sleep(0.05)
    else:
        sys.exit("VM service did not start")
    if sys.argv[1] == "check-kvm":
        fd = os.open("/dev/kvm", os.O_RDWR)
        os.close(fcntl.ioctl(fd, 0xAE01, 0))  # KVM_CREATE_VM
