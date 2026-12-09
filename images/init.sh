#!/bin/sh
# PID 1 of a workspace: tini reaps what the agent's processes leave behind,
# and the supervisor runs under it.
cd /
exec /opt/mindhead/lib/compat.sh tini -- /opt/mindhead/bin/mindhead guest "$@"
