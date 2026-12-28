#!/usr/bin/env bash
# Build only the binder, linker and workspace packer before handing off to Lyren.
set -euo pipefail
units=
if [[ $# == 0 ]]; then
    jobs=$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN)
elif [[ $# == 2 && $1 == --jobs && $2 =~ ^[1-9][0-9]?$ && $2 -le 64 ]]; then
    jobs=$2
elif [[ $# == 2 && $1 == --mac-units && -d $2 ]]; then
    units=$2
elif [[ $# == 4 && $1 == --mac-units && -d $2 && $3 == --tools && -d $4 ]]; then
    units=$2
    export LYREN_NEXT_TOOLS=$4
else
    echo 'Usage: ./x boot [--jobs N], with N from 1 to 64' >&2
    exit 2
fi
host=$(uname -s)-$(uname -m)
if [[ $host != Darwin-arm64 && $host != Linux-x86_64 ]]; then
    echo 'Expected Apple silicon or Linux x86-64.' >&2
    exit 1
fi
if [[ $(uname -r) == *-Microsoft ]]; then
    echo 'WSL 1 lacks memfd_create. Use WSL 2: wsl --set-version NAME 2' >&2
    exit 1
fi
# On a terminal, show the plain output of a second run of this script.
if [[ $host == Darwin-arm64 && -z $units ]] && source .x/boot-ui.sh; then
    set +e
    boot_console "$jobs"
    exit
fi

source .x/first_stage.sh
api=(lyren/build/native/records.lyr .x/native_host.lyr)

# The program that shows the tasks of ./x. Its files are in one scope.
display() {
    join "$n"/{process,{host,report,file,signal}_process}.lyr \
        .x/display/{state,strings,system,log,lyre,main}.lyr
}

# Join the units that this script compiles on a Mac into the directory $1. Few pull
# requests run on a Mac, so lyren/build/tests/darwin_units.lyr asks for them with
# --mac-units and compiles them on Linux.
darwin_units() {
    local linker
    linker=("$1/arm64.lyr" "$n"/{process_table,darwin_threads,darwin_files,darwin_sockets,darwin_process}.lyr)
    {
        cat "$n"/{darwin_macho,darwin_helpers,darwin_segment}.lyr
        sed '/^let main :/,$d' "$n/darwin_arm64.lyr"
        cat "$n/darwin_host.lyr"
    } > "$1/arm64.lyr"
    binder layout | dense > "$1/plain_bind.lyr"
    join "${linker[@]}" > "$1/plain_link.lyr"
    # The packer binds every unit with the wide limits of C0 and links the
    # longest images.
    binder layout_wide "$n/process.lyr" | dense > "$1/bind.lyr"
    join "$n/memory.lyr" "${linker[@]}" "$n/process.lyr" > "$1/link.lyr"
    # The first line of the packer asks for memory, as in the driver. One worker
    # can build every tool.
    join lyren/cli/memory.lyr "${api[@]}" \
        .x/{build_steps,workspace,darwin_sources,darwin_units}.lyr \
        .x/{coda_tools,darwin_coda,darwin_pack,reuse,workers}.lyr \
        > "$1/pack.lyr"
    # The packer makes its filters with these three.
    join "$n/process.lyr" coda/lift/lift_main.lyr > "$1/lift.lyr"
    join "$n/process.lyr" coda/graph/optimize_main.lyr > "$1/optimize.lyr"
    if [[ -z $units ]]; then
        LYREN_JOIN_RAW=1 join "$n/process.lyr" coda/targets/aarch64_macos.files > "$1/aarch64_macos.lyr"
    else
        join "$n/process.lyr" coda/targets/aarch64_macos.files > "$1/aarch64_macos.lyr"
    fi
    join "${api[@]}" .x/old_installs.lyr > "$1/old_installs.lyr"
    display > "$1/task_display.lyr"
}

if [[ -n $units ]]; then
    darwin_units "$units"
    source .x/lyre.sh
    lyre_unit > "$units/lyre.lyr"
    exit
fi

umask 077
mkdir -p .work
w=$(mktemp -d "$PWD/.work/boot.XXXXXXXX")
step=start
trap stopped EXIT
# .x/old_installs.lyr says what the two lines of this file mean.
echo "${w##*/}" > "$w/history"

# Say what comes next. .x/boot-ui.sh knows these lines.
step() {
    step=$1
    echo "$1" >&2
}

# A boot that stops says where, because not every program says why. Background
# jobs still write to the directory.
stopped() {
    local status=$?
    wait
    rm -rf "$w"
    if ((status)); then
        echo "The boot stopped with status $status in the step \"$step\"." >&2
    fi
}

# The first programs on a Mac make one system call for each byte. cat reads their
# files, and collect writes them in one go.
collect() {
    local whole
    whole=$(mktemp) && cat > "$whole" && cat "$whole" > "$1" && rm "$whole"
}

# Compile the unit $1 with $2 and write what $3 makes of the image to $4.
translate() {
    cat "$w/$1.lyr" | "$2" | "$3" | collect "$4" || refused "$w/$1.lyr" "$2"
}

# The install that .work/boot-path names, or nothing.
current_install() {
    local driver
    driver=$(cat .work/boot-path 2>/dev/null || true)
    echo "${driver%/lyr}"
}

# Make an install the current one. The one before it stays beside it.
name_install() {
    local before
    before=$(current_install)
    printf '%s/lyr\n' "$1" > "$w/current"
    mv -f "$w/current" .work/boot-path
    printf '%s\n' "${1##*/}" "${before##*/}" > "$1/history"
}

# Remove the installs that nobody uses. This cannot make a boot fail.
finish() {
    "$1/old_installs" .work || true
    if [[ -t 1 ]]; then echo 'Ready. Run ./x to list tasks.'
    else printf 'Built %s/lyr\n' "$1"; fi
}

mach() {
    "$linker" -arch arm64 -platform_version macos 13.0 13.0 \
        -syslibroot "$sdk" -lSystem -o "$w/$1" "$w/$1.o"
}

# Only take something from a complete install for the same system. Its digests are in
# `outputs`. The one before the current one is there for somebody who goes back one step.
#
# What makes an install has three parts: `host` is the system, `toolchain` has the texts
# of the first programs, C0 up to the linker, and `filters` those of the programs that
# make the filters, with the packer. If one of the last two differs, that part is built
# again. The packer then finds out if the tools of the install are still right, see
# .x/reuse.lyr. `helpers` has the texts of the programs that no tool depends on.
previous=
same=0
find_previous() {
    local current name prior level LC_ALL=C
    {
        printf '%s\n' "$way"
        if [[ $host == Darwin-arm64 ]]; then
            printf '%s\n' "$sdk" "$linker"
            /usr/bin/xcrun --sdk macosx --show-sdk-version
            "${sum[@]}" "$linker"
        fi
    } > "$w/host"
    {
        # The texts of this directory have all of C0 but its entry.
        "${sum[@]}" "$seed" "$c"/{compiler.b0,b0_entry.lyr} .x/{boot,first_stage,join}.sh
        (cd "$w" && "${sum[@]}" *.lyr) | grep -v "$filters" | grep -v "$helpers"
    } > "$w/toolchain"
    (cd "$w" && "${sum[@]}" *.lyr) | grep "$filters" > "$w/filters"
    (cd "$w" && "${sum[@]}" *.lyr) | grep "$helpers" > "$w/helpers"
    # Each tree that a tool is built from. Imports lead out of lyren/, to tono/ too.
    local trees=(.config.lyr lyren coda tono)
    # A boot that reuses all tools stops before it links the lyre of a Mac.
    [[ $host != Darwin-arm64 ]] || trees+=(.x/lyre)
    find "${trees[@]}" -name .x -prune -o \( -name '*.lyr' -o -name '*.files' \) \
        -exec "${sum[@]}" {} + | LC_ALL=C sort > "$w/sources"
    [[ ${LYREN_BOOT_REBUILD:-0} != 1 ]] || return 0
    current=$(current_install)
    name=${current##*/}
    for name in "$name" "$(sed -n 2p ".work/$name/history" 2>/dev/null)"; do
        prior=$PWD/.work/$name
        [[ $name == boot.???????? && -x $prior/lyr ]] || continue
        cmp -s "$w/host" "$prior/host" || continue
        (cd "$prior" && "${sum[@]}" -c outputs >/dev/null 2>&1) || continue
        level=1
        if cmp -s "$w/toolchain" "$prior/toolchain"; then
            level=2
            if cmp -s "$w/filters" "$prior/filters"; then level=3; fi
        fi
        if ((same < level)); then previous=$prior same=$level; fi
        ((level == 3)) && cmp -s "$w/sources" "$prior/sources" || continue
        cmp -s "$w/helpers" "$prior/helpers" || continue
        echo 'Reusing workspace tools' >&2
        "$prior/lyr" tasks >/dev/null
        [[ $current -ef $prior ]] || name_install "$prior"
        finish "$prior"
        exit 0
    done
}

# Take the first programs from the install that has them already, and with the same texts
# also those that make the filters. On Linux an install has the first ones in `first`,
# because Coda makes its other bind and link. The packer needs `filter` to make Coda.
reuse_toolchain() {
    step 'Reusing native toolchain'
    if [[ $host == Darwin-arm64 ]]; then
        cp "$previous"/{bind,link} "$w/"
    else
        mkdir "$w/first" && ln "$previous"/first/* "$w/first/"
        cp "$w"/first/* "$w/"
        ((same < 3)) || rm "$w/filter"
    fi
    if ((same == 3)) && [[ -d $previous/coda ]]; then
        mkdir "$w/coda" && ln "$previous"/coda/* "$w/coda/"
    fi
    own_programs
}

# The packer and the helpers. Each stays if its text and the first programs do.
own_programs() {
    local name
    for name in "${own[@]}"; do
        if ((1 < same)) && cmp -s "$w/$name.lyr" "$previous/$name.lyr"; then
            cp "$previous/$name" "$w/"
        else
            step "Building $name"
            "$make" "$name" bind link
        fi
    done
}

darwin_make() {
    translate "$1" "$w/$2" "$w/$3" "$w/$1.o"
    mach "$1"
}

darwin_tools() {
    step 'Compiling c0'
    (cd "${seed%/*}" && /usr/bin/shasum -a 256 -c darwin.sha256 >/dev/null)
    cp "$seed" "$w/seed.o"
    mach seed
    cat "$c/compiler.b0" | "$w/seed" | collect "$w/c0.o"
    mach c0
    step 'Compiling bind and link'
    darwin_make plain_bind c0 seed &
    darwin_make plain_link c0 seed
    wait "$!"
    # These two have buffers. The plain pair is there only to build them.
    step 'Building bind and link'
    darwin_make bind plain_bind plain_link &
    darwin_make link plain_bind plain_link
    wait "$!"
    own_programs
}

# The display plays a lyre that these tools have just built. A trial run at
# the end of its input shows that it works.
darwin_lyre() {
    source .x/lyre.sh
    lyre_unit > "$w/lyre.lyr"
    if cmp -s "$w/lyre.lyr" .work/lyre.lyr; then return; fi
    translate lyre "$w/bind" "$w/link" "$w/lyre.o"
    mach lyre
    "$w/lyre" 3</dev/null 4>/dev/null 5>/dev/null
    rm -f .work/lyre.lyr
    mv -f "$w/lyre" .work/lyre
    mv "$w/lyre.lyr" .work/lyre.lyr
    echo 'Linked lyre' >&2
}

# The packer joins the last four of these itself. They are a part of the key. The raw one
# has modules of the full dialect, and the packer looks at what becomes of them.
linux_units() {
    first_units "$w"
    binder layout | dense > "$w/bind.lyr"
    first_linker > "$w/link.lyr"
    join "${api[@]}" .x/{build_steps,workspace,coda_tools}.lyr \
        .x/{pack,reuse,workers}.lyr > "$w/pack.lyr"
    join "${api[@]}" .x/{build_steps,workspace,tool_sizes}.lyr > "$w/tool_sizes.lyr"
    join "${api[@]}" .x/old_installs.lyr > "$w/old_installs.lyr"
    display > "$w/task_display.lyr"
    compiler layout_wide "$c/b0_entry.lyr" > "$w/c0_wide.lyr"
    join coda/lift/lift_main.lyr > "$w/lift.lyr"
    join coda/graph/optimize_main.lyr > "$w/optimize.lyr"
    LYREN_JOIN_RAW=1 join coda/targets/x64_linux.files > "$w/x64_linux.lyr"
}

linux_make() {
    translate "$1" "$w/$2" "$w/$3" "$w/$1.new"
    chmod 700 "$w/$1.new"
    mv -f "$w/$1.new" "$w/$1"
}

linux_tools() {
    step 'Compiling c0'
    first_tools "$w"
    step 'Compiling bind and link'
    linux_make bind c0 filter &
    linux_make link c0 filter
    wait "$!"
    mkdir "$w/first" && cp "$w"/{c0,lower,filter,bind,link} "$w/first/"
    own_programs
}

# With LYREN_BOOT_DIRECT=1 no tool goes through Coda.
way=coda
if [[ ${LYREN_BOOT_DIRECT:-0} == 1 ]]; then way=direct; fi
own=(pack old_installs task_display)
helpers=' \(old_installs\|task_display\|tool_sizes\).lyr$'
if [[ $host == Darwin-arm64 ]]; then
    step 'Locating macOS SDK'
    sdk=$(/usr/bin/xcrun --sdk macosx --show-sdk-path)
    seed=lyren/bootstrap/b0/native/darwin-arm64.o
    sum=(/usr/bin/shasum -a 256)
    # LYREN_LD names another linker by absolute path.
    linker=${LYREN_LD:-$(/usr/bin/xcrun --find ld)}
    filters=' \(pack\|lift\|optimize\|aarch64_macos\).lyr$'
    make=darwin_make
    step='Joining the first units'
    darwin_units "$w"
    find_previous
    if ((1 < same)); then reuse_toolchain; else darwin_tools; fi
    if [[ -n ${LYREN_LYRE:-} ]]; then darwin_lyre & fi
else
    seed=$linux_seed
    sum=(sha256sum)
    filters=' \(pack\|c0_wide\|lift\|optimize\|x64_linux\).lyr$'
    make=linux_make
    own+=(tool_sizes)
    step='Joining the first units'
    linux_units
    find_previous
    if ((1 < same)); then reuse_toolchain; else linux_tools; fi
fi

build_tools() {
    local status=0
    step 'Building workspace tools'
    if [[ $host == Darwin-arm64 ]]; then
        "$w/pack" "$w" "$sdk" "$linker" "$jobs" "$way" ${previous:+"$previous"} || status=$?
        rm -rf "$w/objects"
    else
        "$w/pack" "$w" "$jobs" "$way" ${previous:+"$previous"} || status=$?
        rm -rf "$w/start" "$w/filter"
    fi
    return "$status"
}

# With status 3 the packer says that the Coda of the install before is not the one of this
# tree, see .x/reuse.lyr. Then it makes Coda as well.
packed=0
build_tools || packed=$?
if ((packed == 3)); then
    rm -r "$w"/{coda,units,workspace-tools}
    [[ $host == Darwin-arm64 ]] || cp "$w/first/filter" "$w/"
    build_tools
elif ((packed)); then
    exit "$packed"
fi
[[ $host == Darwin-arm64 ]] || "$w/tool_sizes" "$w/workspace-tools"
# A driver locks this file while it runs, and so its install stays.
: > "$w/workspace-tools/lock"
step 'Checking lyr tasks'
"$w/lyr" tasks >/dev/null
(
    cd "$w"
    made=("${own[@]}" bind link lyr units/*)
    made+=($(find workspace-tools -type f) *.lyr)
    if [[ $host != Darwin-arm64 ]]; then made+=(c0 lower first/*); fi
    if [[ $way == coda ]]; then made+=(coda/*); fi
    "${sum[@]}" "${made[@]}" > outputs
)
trap - EXIT
name_install "$w"
finish "$w"
