#!/bin/sh
# Bun reads .env and bunfig.toml from the current folder, which here is the
# repository's. The supervisor and its CLI must not.
exec /opt/mindhead/lib/bun --no-env-file --config=/dev/null /opt/mindhead/guest.js "$@"
