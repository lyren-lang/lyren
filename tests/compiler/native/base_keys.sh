#!/usr/bin/env bash
# Add to PASSES the keys that the suites have in the first parent of HEAD, which for the
# merge that CI tests is main. A pull request leaves a suite with such a key as it was.
# Run this from the root of the repository, with a depth of 2 or more.
#
#     bash tests/compiler/native/base_keys.sh PASSES --all LANES
#
# Without these keys all suites run, so a failure here is only a note.
passes=$(realpath "$1") && shift
base=$(mktemp -d)
{
    git worktree add --detach "$base/tree" HEAD^1 && cd "$base/tree" && mkdir "$base/out" &&
        bash .x/first_stage.sh . &&
        bash .x/join.sh --used tests/compiler/runner.lyr | ./bind | ./link > replay &&
        chmod 700 replay &&
        ./replay lyren/bootstrap/b0/native/linux0.static "$base/out" "$@" \
            --results "$base/passes" --keys
} > "$base/log" 2>&1 || { tail -n 20 "$base/log"; echo "No keys of the base, so no suite is left out"; exit 0; }
cat "$base/passes" >> "$passes"
echo "The base has the keys of $(wc -l < "$base/passes") suites"
