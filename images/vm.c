// Static so the same shim also works in custom harness images.
#define _GNU_SOURCE
#include <errno.h>
#include <signal.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>

static int channel;

static void forward(int sig) {
    int saved = errno;
    unsigned char value = sig;
    send(channel, &value, 1, MSG_NOSIGNAL | MSG_DONTWAIT);
    errno = saved;
}

int main(int argc, char **argv) {
    struct sockaddr_un addr = {.sun_family = AF_UNIX, .sun_path = "\0mindhead.vm"};
    channel = socket(AF_UNIX, SOCK_SEQPACKET, 0);
    if (connect(channel, (void *)&addr, offsetof(struct sockaddr_un, sun_path) + sizeof("mindhead.vm"))) {
        if (getenv("MINDHEAD_VMS")) perror("Virtual machine service unavailable");
        else fputs("Virtual machines aren't switched on for this workspace. Ask a person to start a workspace with --vms on.\n", stderr);
        return 126;
    }

    char *cwd = getcwd(NULL, 0);
    if (!cwd) { perror("getcwd"); return 126; }
    argv[0] = basename(argv[0]);
    size_t size = strlen(cwd) + 1;
    for (int i = 0; i < argc; i++) size += strlen(argv[i]) + 1;
    char *packet = malloc(size);
    if (!packet) return 126;
    char *next = stpcpy(packet, cwd) + 1;
    for (int i = 0; i < argc; i++) next = stpcpy(next, argv[i]) + 1;

    // Pass the actual terminal/pipes, including separate stderr and EOF.
    int streams[] = {0, 1, 2};
    union { struct cmsghdr align; char data[CMSG_SPACE(sizeof streams)]; } control = {0};
    struct iovec body = {packet, size - 1};
    struct msghdr msg = {.msg_iov = &body, .msg_iovlen = 1,
                          .msg_control = control.data, .msg_controllen = sizeof control};
    struct cmsghdr *fds = CMSG_FIRSTHDR(&msg);
    fds->cmsg_level = SOL_SOCKET;
    fds->cmsg_type = SCM_RIGHTS;
    fds->cmsg_len = CMSG_LEN(sizeof streams);
    memcpy(CMSG_DATA(fds), streams, sizeof streams);
    if (sendmsg(channel, &msg, MSG_NOSIGNAL) < 0) { perror("vm request"); return 126; }
    signal(SIGINT, forward);
    signal(SIGTERM, forward);
    signal(SIGHUP, forward);
    signal(SIGQUIT, forward);
    unsigned char result;
    if (read(channel, &result, 1) == 1) return result;
    fputs("Virtual machine service disconnected\n", stderr);
    return 126;
}
