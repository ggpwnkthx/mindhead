// A rootless bind mount can look like a regular file to readdir (and find
// -type). Stat each path. Mountinfo escapes spaces, tabs, newlines and '\'.
export const deviceScan = `
set -eu
export PATH=/usr/bin:/bin
find /dev -exec sh -ec '
  for p do
    if ! [ -L "$p" ] && { [ -c "$p" ] || [ -b "$p" ]; }; then
      stat -c "%f %t:%T %n" "$p"
    fi
  done
' sh {} +
while read -r id parent dev root path rest; do
  case "$path" in /dev/*) continue ;; esac
  p=$(printf '%b_' "$path")
  p=\${p%_}
  if [ -c "$p" ] || [ -b "$p" ]; then stat -c '%f %t:%T %n' "$p"; fi
done < /proc/self/mountinfo
`;
