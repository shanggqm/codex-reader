// macOS only. Keep Reader's two anonymous CDP pipes, but let the desktop
// app own privacy requests even when Reader was started by another GUI app.
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <spawn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

extern char **environ;
static volatile sig_atomic_t child_pid;
static volatile sig_atomic_t cancelled;

static void terminate(int sig) {
    cancelled = sig;
    if (child_pid > 0) kill(child_pid, SIGTERM);
}

static int fail(const char *message, int error) {
    fprintf(stderr, "启动失败：%s%s%s\n", message, error ? " · " : "", error ? strerror(error) : "");
    return 1;
}

int main(int argc, char **argv) {
    if ((argc != 2 && argc != 3) || argv[1][0] != '/' ||
        (argc == 3 && strncmp(argv[2], "--user-data-dir=/", 17) != 0))
        return fail("启动参数无效", 0);
    if (fcntl(3, F_GETFD) < 0 || fcntl(4, F_GETFD) < 0)
        return fail("调试管道不可用", errno);

    // Both SPI symbols are optional. Never silently fall back to inherited
    // responsibility or a listening socket on unsupported macOS releases.
    int (*disclaim)(posix_spawnattr_t *, int) =
        dlsym(RTLD_DEFAULT, "responsibility_spawnattrs_setdisclaim");
    pid_t (*owner)(pid_t) =
        dlsym(RTLD_DEFAULT, "responsibility_get_pid_responsible_for_pid");
    if (!disclaim || !owner)
        return fail("当前 macOS 缺少独立启动接口，请直接打开客户端", 0);

    struct sigaction action = {.sa_handler = terminate};
    sigemptyset(&action.sa_mask);
    if (sigaction(SIGTERM, &action, NULL) || sigaction(SIGINT, &action, NULL) ||
        sigaction(SIGHUP, &action, NULL)) return fail("无法设置退出处理", errno);
    posix_spawnattr_t attr;
    posix_spawn_file_actions_t files;
    int err;
    if ((err = posix_spawnattr_init(&attr)) ||
        (err = posix_spawnattr_setflags(&attr, POSIX_SPAWN_START_SUSPENDED)) ||
        (err = disclaim(&attr, 1)) ||
        (err = posix_spawn_file_actions_init(&files)) ||
        (err = posix_spawn_file_actions_addopen(&files, STDERR_FILENO, "/dev/null", O_WRONLY, 0)))
        return fail("无法配置独立启动，请直接打开客户端", err);

    char *args[] = {argv[1], "--remote-debugging-pipe", argv[2],
        "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
        "--disable-background-timer-throttling", NULL};
    pid_t pid;
    err = posix_spawn(&pid, argv[1], &files, &attr, args, environ);
    posix_spawn_file_actions_destroy(&files);
    posix_spawnattr_destroy(&attr);
    close(3);
    close(4);
    if (err) return fail("无法启动客户端", err);
    child_pid = pid;
    // Verify before allowing the application to execute any code.
    if (cancelled || owner(pid) != pid || kill(pid, SIGCONT)) {
        kill(pid, SIGKILL);
        while (waitpid(pid, NULL, 0) < 0 && errno == EINTR) {}
        return fail("未能确认客户端独立管理权限，已停止启动", 0);
    }
    int status;
    while (waitpid(pid, &status, 0) < 0)
        if (errno != EINTR) return fail("等待客户端退出失败", errno);
    child_pid = 0;
    if (WIFEXITED(status)) return WEXITSTATUS(status);
    return 128 + WTERMSIG(status);
}
