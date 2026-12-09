#!/bin/sh
# Runs one of the programs in /opt/mindhead/lib with the C library it came with.
lib=/opt/mindhead/lib
name="$1"; shift
exec "$lib/glibc/ld.so" --library-path "$lib/glibc" "$lib/$name" "$@"
