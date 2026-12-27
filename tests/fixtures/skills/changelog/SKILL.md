---
name: changelog
description: Add an entry to CHANGELOG.md for a change.
---

# Changelog

1. Look at the commits since the last tag: `git log --oneline $(git describe --tags --abbrev=0)..`
2. Put what users notice under "Unreleased", newest first, a line each.
3. Leave out refactoring and tests. If you aren't sure about one, ask.
