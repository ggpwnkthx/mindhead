// Static so the same shim also works in custom harness images.
#define _GNU_SOURCE
#include <errno.h>
#include <signal.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <unistd.h>

static int channel;

static void forward(int sig) {
    int saved = errno;
    unsigned char value = sig;
    send(channel, &value, 1, MSG_NOSIGNAL | MSG_DONTWAIT);
    errno = saved;
}

static void try_next(const char *tool, char **argv) {
    struct stat self, file;
    const char *path = getenv("PATH");
    if (!path || stat("/proc/self/exe", &self)) return;

    // Compare inodes so repeated entries and links to this shim cannot loop.
    int past_shim = 0;
    do {
        const char *end = strchr(path, ':');
        size_t length = end ? (size_t)(end - path) : strlen(path);
        char *candidate;
        if (asprintf(&candidate, "%.*s/%s", (int)(length ? length : 1),
                     length ? path : ".", tool) < 0) break;
        if (!stat(candidate, &file) && file.st_dev == self.st_dev && file.st_ino == self.st_ino) {
            past_shim = 1;
        } else if (past_shim) {
            execvp(candidate, argv);
            if (errno != ENOENT && errno != ENOTDIR && errno != EACCES) {
                perror(candidate);
                exit(126);
            }
        }
        free(candidate);
        path = end ? end + 1 : NULL;
    } while (path);
}

int main(int argc, char **argv) {
    struct sockaddr_un addr = {.sun_family = AF_UNIX, .sun_path = "\0mindhead.vm"};
    const char *tool = basename(argv[0]);
    channel = socket(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0);
    if (channel < 0 || connect(channel, (void *)&addr, offsetof(struct sockaddr_un, sun_path) + sizeof("mindhead.vm"))) {
        // With VMs enabled, the VM image wins: it has the firmware and any KVM access.
        if (getenv("MINDHEAD_VMS")) perror("Virtual machine service unavailable");
        else {
            if (channel >= 0) close(channel);
            try_next(tool, argv);
            fputs("Virtual machines aren't switched on for this workspace. Ask a person to start a workspace with --vms on.\n", stderr);
        }
        return 126;
    }

    char *cwd = getcwd(NULL, 0);
    if (!cwd) { perror("getcwd"); return 126; }
    size_t size = strlen(cwd) + 1;
    size += strlen(tool) + 1;
    for (int i = 1; i < argc; i++) size += strlen(argv[i]) + 1;
    char *packet = malloc(size);
    if (!packet) { perror("Virtual machine request allocation failed"); return 126; }
    char *next = stpcpy(packet, cwd) + 1;
    next = stpcpy(next, tool) + 1;
    for (int i = 1; i < argc; i++) next = stpcpy(next, argv[i]) + 1;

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
    if (sendmsg(channel, &msg, MSG_NOSIGNAL) < 0) {
        if (errno == EMSGSIZE)
            fputs("Virtual machine request is too large (arguments and working directory must fit in about 200 KiB).\n", stderr);
        else perror("Could not send virtual machine request");
        return 126;
    }
    signal(SIGINT, forward);
    signal(SIGTERM, forward);
    signal(SIGHUP, forward);
    signal(SIGQUIT, forward);
    unsigned char result[512];
    ssize_t received = read(channel, result, sizeof result);
    if (received > 0) {
        // A fork failure can carry a diagnostic to print locally.
        if (received > 1 && result[0] == 126) fwrite(result + 1, 1, received - 1, stderr);
        return result[0];
    }
    fputs("Virtual machine service disconnected\n", stderr);
    return 126;
}
