#!/bin/bash
# Opt in through LYREN_LD for one native build. Let lyr choose the SDK,
# deployment target, object and output path as usual.
set -euo pipefail
source_dir=$(dirname "$0")
object=$(mktemp "${TMPDIR:-/tmp}/lyren-accelerate.XXXXXXXX")
trap 'unlink "$object"' EXIT
/usr/bin/xcrun clang -O3 -arch arm64 -mmacosx-version-min=13.0 \
    -c "$source_dir/shim.c" -o "$object"
/usr/bin/ld "$@" "$object" -framework Accelerate
