#!/bin/sh
set -eu

CDPATH='' cd -P "$(dirname "$0")"
if [ "${1-}" = dev ]; then
    shift
    # libgit2 cannot open SHA-256 checkouts. Use the pinned shell without importing the tree.
    exec nix --extra-experimental-features "nix-command flakes" develop -f ./shell.nix "$@"
fi

# Link this workspace with mold where it supports Mach-O, from 3.1 on.
if [ -z "${LYREN_LD+set}" ] && LYREN_LD=$(command -v ld64.mold); then
    export LYREN_LD
else
    [ -n "${LYREN_LD-}" ] || unset LYREN_LD
fi

if [ "${1-}" = boot ]; then
    shift
    exec bash .x/boot.sh "$@"
fi

# The same viewer serves a saved snapshot and the live feed.
dashboard() {
    # The page loads nothing, so each file that a style names goes into it.
    embed() {
        while IFS= read -r line; do
            file=${line#*url(../../}
            if [ "$file" = "$line" ]; then printf '%s\n' "$line"; continue; fi
            file=${file%%)*}
            case $file in *.svg) kind=image/svg+xml ;; *) kind=font/ttf ;; esac
            printf '%s' "${line%%url(*}url(data:$kind;base64,"
            base64 < "$file" | tr -d '\n'
            printf '%s\n' ")${line#*)}"
        done
    }
    {
        sed "/^<link /,\$d; s/^<html lang=\"en\">/<html lang=\"en\"${watch:+ data-watch}>/" \
            .x/dashboard/index.html
        echo '<link rel="icon" href="url(../../site/public/assets/mark.svg)">' | embed |
            sed 's/"url(\(.*\))"/"\1"/'
        echo '<style>'
        cat site/ui/palette.css
        embed < .x/dashboard/style.css
        echo '</style></head><body>'
        if [ -z "$watch" ]; then
            echo '<script type="application/json" id="snapshot">'
            sed 's/</\\u003c/g' .work/progress.json
            echo '</script>'
        fi
        echo '<script>'
        cat .x/dashboard/snapshot.js .x/dashboard/rings.js .x/dashboard/dashboard.js
        echo '</script></body></html>'
    }
}

watch=
if [ "${1-}" = dashboard ]; then
    usage='Usage: ./x dashboard [--watch [--interval seconds] [--port number]]'
    shift
    case ${1-} in
        --help) echo "$usage"; exit ;;
        --watch)
            shift
            [ "${1-}" != --help ] || { echo "$usage"; exit; }
            exec node .x/dashboard/watch.mjs "$@" ;;
        # watch.mjs asks for its tools in a directory that it owns and removes.
        --prepare) watch=${2:?}; set -- progress ;;
        '')
            [ -s .work/progress.json ] || { echo 'Run ./x progress first.' >&2; exit 1; }
            page=$(mktemp .work/page.XXXXXXXX)
            trap 'rm -f "$page"' EXIT
            dashboard > "$page"
            mv "$page" .work/dashboard.html
            echo 'Open .work/dashboard.html'
            exit ;;
        *) echo "$usage" >&2; exit 2 ;;
    esac
fi

if [ "${1-}" = tui ]; then
    if [ "$#" -gt 2 ] || [ "${2-}" = --help ]; then
        echo 'Usage: ./x tui [progress.json]'
        if [ "$#" -gt 2 ]; then exit 2; fi
        exit
    fi
    snapshot=${2-.work/progress.json}
    [ -s "$snapshot" ] || { echo "Missing $snapshot. Run ./x progress first." >&2; exit 1; }
    if ! [ -t 0 ] || ! [ -t 1 ] || [ "${TERM-}" = dumb ]; then
        exec node .x/dashboard/terminal.mjs "$snapshot"
    fi
fi

lyr=${LYREN:-lyr}
if [ -z "${LYREN:-}" ] && [ -f .work/boot-path ]; then
    IFS= read -r lyr < .work/boot-path
    # A boot from before the command was called lyr recorded another name.
    [ "${lyr##*/}" = lyr ] || lyr=lyr
fi
if ! lyr=$(command -v "$lyr"); then
    echo 'Run ./x boot first or set LYREN to an existing lyr.' >&2
    exit 127
fi

# The collector and terminal reader use the same native process imports.
if [ "${1-}" = progress ] || [ "${1-}" = tui ]; then
    boot=${lyr%/*}
    tools=$boot/workspace-tools
    work=$watch
    if [ -z "$work" ]; then
        work=$(mktemp -d .work/progress.XXXXXXXX)
        trap 'rm -rf "$work"' EXIT
    fi
    progress_program() {
        "$2" < "$work/$1.lyr" > "$work/$1.image"
        if [ "$(uname -s)" = Darwin ]; then
            "$3" < "$work/$1.image" > "$work/$1.o"
            /usr/bin/ld -arch arm64 -platform_version macos 13.0 13.0 \
                -syslibroot "$(xcrun --sdk macosx --show-sdk-path)" -lSystem \
                -o "$work/$1" "$work/$1.o"
        else
            "$4" < "$work/$1.image" > "$work/$1"
            chmod 700 "$work/$1"
        fi
    }
    if [ "$1" = tui ]; then
        bash .x/join.sh lyren/build/native/records.lyr \
            .x/dashboard/tui.lyr .x/dashboard/screen.lyr > "$work/tui.lyr"
        progress_program tui "$boot/bind" "$boot/link" "$boot/link"
        # A boot on a Mac keeps the painter of its lyre. Take it if it is still current.
        painter=
        if [ -x .work/lyre ] &&
            bash -c '. .x/lyre.sh; lyre_unit' | cmp -s - .work/lyre.lyr; then
            painter=.work/lyre
        fi
        node .x/dashboard/terminal.mjs "$snapshot" "$work/tui" "$painter"
        exit
    fi
    if [ "$#" != 1 ] && { [ "$#" != 2 ] || [ "$2" != --github ]; }; then
        echo 'Usage: ./x progress [--github]' >&2
        exit 2
    fi
    bash .x/join.sh lyren/build/native/records.lyr .x/native_host.lyr \
        .x/report.lyr .x/evidence.lyr .x/progress/main.lyr .x/progress/issues.lyr \
        > "$work/report.lyr"
    progress_program report "$boot/bind" "$boot/link" "$boot/link"
    "$work/report" --reader > "$work/cases.lyr"
    progress_program cases "$tools/c0_wide" "$tools/darwin_arm64" "$tools/filter"
    bash .x/join.sh .x/laws.lyr .x/coverage.lyr > "$work/coverage.lyr"
    progress_program coverage "$tools/c0_wide" "$tools/darwin_arm64" "$tools/filter"
    if [ -n "$watch" ]; then
        dashboard > "$work/index.html"
        exit
    fi
    "$work/report" "$work" > "$work/progress.json"
    if [ "${2-}" = --github ]; then
        # Ask only for the linked numbers. No source text goes into the query.
        query=$(jq -r '
            [.issueLinks[].number] | unique |
            map("i\(.):issue(number:\(.)){number title state}") |
            "query {repository(owner:\"ubugeeei-prod\",name:\"lyren\"){__typename \(join(" "))}}"
        ' "$work/progress.json")
        gh api graphql -f query="$query" --jq '[.data.repository[] | objects]' \
            > "$work/issues.json"
        jq -ce --slurpfile issues "$work/issues.json" \
            'select($issues[0] | type == "array") | .issues = $issues[0]' \
            "$work/progress.json" > "$work/enriched.json"
        mv "$work/enriched.json" "$work/progress.json"
    fi
    mv "$work/progress.json" .work/progress.json
    echo 'Updated .work/progress.json'
    exit
fi

# The driver of the last boot builds .x/tasks.lyr after a change or another boot,
# and LYREN does if there was no boot.
tasks=.work/tasks
if ! [ "$tasks" -nt .x/tasks.lyr ] || ! [ "$tasks" -nt .work/boot-path ]; then
    builder=$lyr
    if [ -f .work/boot-path ]; then IFS= read -r builder < .work/boot-path; fi
    [ -x "$builder" ] || builder=$lyr
    [ -d .work ] || mkdir -m 700 .work
    if ! said=$("$builder" build --dialect full lyren/std/next/host.lyr \
        lyren/std/next/list.lyr lyren/std/next/text.lyr lyren/std/time/time.lyr \
        lyren/std/next/process.lyr .x/tasks.lyr --out "$tasks.$$" 2>&1); then
        printf '%s\n' "$said" >&2
        exit 1
    fi
    mv -f "$tasks.$$" "$tasks"
fi

# The boot has also built the display from .x/display. Without a boot there is none.
display=
if [ -f .work/boot-path ]; then
    IFS= read -r display < .work/boot-path
    display=${display%/*}/task_display
fi
if [ -x "$display" ]; then exec "$display" "$tasks" "$lyr" "$@"; fi
exec "$tasks" plain "$lyr" "$@"
