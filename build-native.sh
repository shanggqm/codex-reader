#!/bin/sh
set -eu
cd "$(dirname "$0")"
work=$(mktemp -d .reader-build.XXXXXXXX)
trap 'rm -r "$work"' EXIT
/usr/bin/clang -arch arm64 -arch x86_64 -mmacosx-version-min=11.0 -Wall -Wextra -O2 \
  reader-spawn.c -o "$work/reader-spawn"
/usr/bin/codesign --force --sign - "$work/reader-spawn"
/usr/bin/codesign --verify --all-architectures "$work/reader-spawn"
mv "$work/reader-spawn" reader-spawn
