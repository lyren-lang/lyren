#!/bin/bash
# Opt in through LYREN_LD for one native build. Let lyr choose the SDK,
# deployment target, object and output path as usual.
set -euo pipefail
source_dir=$(cd "$(dirname "$0")" && pwd)
objects=$(mktemp -d "${TMPDIR:-/tmp}/lyren-linalg.XXXXXXXX")
trap 'rm -r "$objects"' EXIT
build() {
  /usr/bin/xcrun clang -O3 -arch arm64 -mmacosx-version-min=13.0 "$@"
}
build -c "$source_dir/shim.c" -o "$objects/shim.o"
build -c "$source_dir/products.c" -o "$objects/products.o"
build -fobjc-arc -I "$source_dir" -c "$source_dir/metal.m" -o "$objects/metal.o"
# From an archive the linker takes only the adapters that the program calls,
# and then drops the frameworks that nothing needs.
/usr/bin/xcrun ar -rcs "$objects/linalg.a" "$objects/shim.o" "$objects/products.o" "$objects/metal.o"
/usr/bin/ld "$@" "$objects/linalg.a" -dead_strip_dylibs \
  -framework Accelerate -framework Metal -framework Foundation
