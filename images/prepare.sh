#!/bin/sh
# Makes any glibc image fit for a workspace: the user, and the folders that
# volumes are mounted on. A new volume takes over the owner of the folder it
# is mounted on, which is how the volumes end up belonging to the agent
# without anything ever running as root in a workspace.
set -eu
uid=59000

if ! /opt/mindhead/lib/bun --version >/dev/null 2>&1; then
  echo "This image can't run Mindhead's tools. It needs glibc: Debian, Ubuntu, Fedora and the like work, Alpine does not." >&2
  exit 1
fi
if ! command -v git >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
  elif command -v dnf >/dev/null 2>&1; then
    dnf -y install git-core && dnf clean all
  else
    echo "This image has no git, and no apt-get or dnf to install it with." >&2
    exit 1
  fi
fi

mkdir -p /home/agent /workspace /mindhead/repo /mindhead/auth
grep -q "^agent:" /etc/group  || echo "agent:x:$uid:" >> /etc/group
grep -q "^agent:" /etc/passwd || echo "agent:x:$uid:$uid:agent:/home/agent:/bin/bash" >> /etc/passwd
[ -e /home/agent/.bashrc ] || printf '%s\n' \
  '[ -z "$PS1" ] && return' \
  'PS1="\[\e[36m\]\W\[\e[0m\] \$ "' \
  'alias ls="ls --color=auto" ll="ls -la --color=auto" grep="grep --color=auto"' \
  > /home/agent/.bashrc
[ -e /home/agent/.profile ] || echo '[ -n "$BASH_VERSION" ] && . "$HOME/.bashrc"' > /home/agent/.profile
chown -R $uid:$uid /home/agent /workspace /mindhead
