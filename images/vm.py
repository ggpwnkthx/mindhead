"""One connection per command, in the workspace's network namespace."""
import fcntl
import os
import select
import signal
import socket
import stat
import subprocess
import sys
import time

ADDRESS = b"\0mindhead.vm"
TOOLS = {"qemu-system-x86_64", "qemu-system-aarch64", "qemu-system-i386",
         "qemu-system-arm", "qemu-img", "qemu-io", "qemu-nbd", "genisoimage"}


def reply(conn, code, streams=(), why=None):
    if why and len(streams) >= 3:
        try:
            os.write(streams[2], (why + "\n").encode())
        except OSError:
            pass  # The caller may have closed its stderr.
    try:
        conn.send(bytes([code]))
    except OSError:
        pass  # The caller may have gone away.


def run(conn, packet, streams, flags):
    if flags & socket.MSG_CTRUNC:
        reply(conn, 126, streams, "Virtual machine request has truncated stream descriptors")
        return
    if flags & socket.MSG_TRUNC:
        reply(conn, 126, streams, "Virtual machine request is too large")
        return
    if len(streams) != 3:
        reply(conn, 126, streams, "Virtual machine request needs three stream descriptors")
        return
    fields = os.fsdecode(packet).split("\0")
    if len(fields) < 2 or not os.path.isabs(fields[0]) or not fields[1]:
        reply(conn, 126, streams, "Invalid virtual machine request: expected a working directory and tool")
        return
    cwd, tool, *args = fields
    if tool not in TOOLS:
        reply(conn, 126, streams, f"Unknown virtual machine tool {tool!r}")
        return
    try:
        child = subprocess.Popen(["/usr/bin/" + tool, *args], cwd=cwd,
                                 stdin=streams[0], stdout=streams[1], stderr=streams[2])
    except OSError as error:
        if error.filename == cwd:
            why = f"Cannot use {cwd!r} in the VM container (only /workspace is shared): {error.strerror}"
        else:
            why = f"Cannot run {tool}: {error.strerror}"
        reply(conn, 127, streams, why)
        return
    for fd in streams:
        os.close(fd)
    streams.clear()
    with child:
        poll = select.poll()
        poll.register(conn, select.POLLIN)
        while child.poll() is None:
            if poll.poll(100):
                try:
                    sig = conn.recv(1)
                except OSError:
                    sig = b""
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
    reply(conn, code if code >= 0 else 128 - code)


def request(conn, fork_error=None):
    # One SOCK_SEQPACKET message: cwd and argv, NUL separated, plus stdio.
    conn.settimeout(1)
    try:
        packet, streams, flags, _ = socket.recv_fds(conn, 256 * 1024, 3)
    except OSError:
        reply(conn, 126)
        return
    try:
        if not packet and not streams:
            return  # Readiness probe or a client that disconnected.
        if fork_error is not None:
            fork_failed(conn, streams, fork_error)
        else:
            conn.settimeout(None)
            run(conn, packet, streams, flags)
    finally:
        for fd in streams:
            os.close(fd)


def fork_failed(conn, streams, error):
    message = f"VM service could not fork: {error.strerror}\n".encode()
    # This runs in the listener. Reopen a stderr pipe nonblocking so a full
    # pipe can't stall it or change the caller's descriptor flags.
    if len(streams) >= 3:
        try:
            if stat.S_ISFIFO(os.fstat(streams[2]).st_mode):
                fd = os.open(f"/proc/self/fd/{streams[2]}", os.O_WRONLY | os.O_NONBLOCK)
                try:
                    os.write(fd, message)
                    message = b""
                finally:
                    os.close(fd)
        except OSError:
            pass
    # For other streams, let the shim write the diagnostic on its own stderr.
    try:
        conn.send(bytes([126]) + message)
    except OSError:
        pass


def serve():
    with socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET) as listener:
        listener.bind(ADDRESS)
        listener.listen()
        signal.signal(signal.SIGCHLD, signal.SIG_IGN)
        while True:
            with listener.accept()[0] as conn:
                try:
                    pid = os.fork()
                except OSError as error:
                    request(conn, error)
                    continue
                if pid == 0:
                    listener.close()
                    signal.signal(signal.SIGCHLD, signal.SIG_DFL)
                    request(conn)
                    return


def check(kvm):
    deadline = time.monotonic() + 30
    while True:
        try:
            with socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET) as conn:
                conn.settimeout(min(0.1, max(0, deadline - time.monotonic())))
                conn.connect(ADDRESS)
            break
        except OSError:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                print("VM service did not start within 30 seconds", file=sys.stderr)
                return 1
            time.sleep(min(0.05, remaining))

    if kvm:
        try:
            fd = os.open("/dev/kvm", os.O_RDWR)
        except OSError as error:
            print(f"/dev/kvm can't be opened by the container's user ({error.strerror.lower()})", file=sys.stderr)
            return 3
        try:
            os.close(fcntl.ioctl(fd, 0xAE01, 0))  # KVM_CREATE_VM
        except OSError as error:
            print(f"/dev/kvm refused KVM_CREATE_VM ({error.strerror.lower()})", file=sys.stderr)
            return 3
        finally:
            os.close(fd)
    return 0


if __name__ == "__main__":
    if len(sys.argv) == 1:
        serve()
    else:
        sys.exit(check(sys.argv[1] == "check-kvm"))
