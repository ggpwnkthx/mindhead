#!/bin/sh
# Prints each http(s) link in the given files that doesn't answer.
grep -ohE 'https?://[^ )>"]+' "$@" | sort -u | while read -r url; do
  curl -fsIL -m 10 -o /dev/null "$url" || echo "dead: $url"
done
