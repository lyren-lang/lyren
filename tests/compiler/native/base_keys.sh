#!/usr/bin/env bash
# Add to PASSES the keys that suites have in the first parent of HEAD, which for the merge
# that CI tests is main. A pull request leaves a suite with such a key as it was. Run this
# from the root of the repository, with a depth of 2 or more. SUITES can be empty for all.
#
#     bash tests/compiler/native/base_keys.sh PASSES SUITES
#
# Without these keys all suites run, so a failure here is only a note.
passes=$(realpath "$1") suites=$2 seed=lyren/bootstrap/b0/native/linux0.static
base=$(mktemp -d)
# Behind || a function goes on after an error in spite of set -e, so join all steps.
{
    set -o pipefail
    git worktree add --detach "$base/tree" HEAD^1 && cd "$base/tree" && mkdir "$base/out" &&
        bash .x/first_stage.sh . &&
        bash .x/join.sh --used tests/compiler/runner.lyr | ./bind | ./link > replay &&
        bash .x/join.sh --used tests/compiler/base_keys.lyr | ./bind | ./link > base_keys &&
        chmod 700 replay base_keys &&
        ./replay "$seed" "$base/out" --only 0 1 &&
        ./base_keys "$suites" "$base/out" "$base/passes" &&
        test -s "$base/passes"
} > "$base/log" 2>&1 || {
    tail -n 5 "$base/log"
    echo "No keys of the base, so no suite is left out"
    exit 0
}
cat "$base/passes" >> "$passes"
echo "The base has the keys of $(wc -l < "$base/passes") suites"
