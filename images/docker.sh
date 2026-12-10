#!/bin/sh
# `docker` and `docker-compose` in a workspace talk to the workspace's own
# engine: a rootless Podman in a container next door, never the host's.
if [ -z "${DOCKER_HOST:-}" ]; then
  echo "This workspace has no container engine. Turn on \"containers\" when creating a workspace to get one." >&2
  exit 1
fi
# podman-remote refuses to start without this folder.
mkdir -p "${XDG_CONFIG_HOME:-$HOME/.config}" 2>/dev/null
case "$(basename "$0")" in docker-compose) exec /opt/mindhead/lib/compat.sh docker-compose "$@" ;; esac
if [ "${1:-}" = compose ]; then shift; exec /opt/mindhead/lib/compat.sh docker-compose "$@"; fi
exec /opt/mindhead/lib/compat.sh podman-remote --url "$DOCKER_HOST" "$@"
