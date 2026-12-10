#!/bin/sh
set -eu
export HOME=/storage/home XDG_RUNTIME_DIR=/run/engine TMPDIR=/storage/tmp PODMAN_IGNORE_CGROUPSV1_WARNING=1
umask 077
mkdir -p "$HOME/.config" "$TMPDIR" "$XDG_RUNTIME_DIR"
umask 022
# Loopback only, in the network namespace the workspace and this share.
exec podman system service --time=0 tcp://127.0.0.1:2375
