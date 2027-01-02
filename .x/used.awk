# Read a unit of S0 and write it with every declaration empty outside the roots.
# .x/join.sh starts this for a list with the line --used.
#
# Every word of a declaration that stays counts, so one more than needed can stay. Only a
# word in a text names nothing, as in the lists of files that the suites have. The
# constructors of a sum stand for it. An import and a declaration without a name always
# stay. Each line keeps its number.
#
# C0 drops unused functions too, but only behind its check, so they count towards its
# limits. Nothing checks what goes here.
index($0, "\"\"\"") {
    print ".x/used.awk: --used does not take a multiline string" > "/dev/stderr"
    failed = 1
    exit 1
}

# C0 allows := next to the name or on a later line. Only a parenthesis
# after := starts a sum. An inferred function can also have bars.
function sum_head(rest) {
    waiting_assign = rest ~ /^[ \t\r]*(\/\/|$)/
    waiting_sum = rest ~ /^[ \t\r]*:=[ \t\r]*(\/\/|$)/
    sum = rest ~ /^[ \t\r]*:=[ \t\r]*[(]/
}

waiting_sum && !/^[ \t\r]*(\/\/|$)/ {
    sum = /^[ \t\r]*[(]/
    waiting_sum = 0
}

waiting_assign && !/^[ \t\r]*(\/\/|$)/ {
    sum_head($0)
}

# S0 also accepts tabs and carriage returns between tokens on a line.
/^let[ \t\r]/ {
    flush_lines()
    waiting_bar = 0
    from[++count] = blocks + 1
    name = $0
    sub(/^let[ \t\r]+([{][^}]*[}][ \t\r]+)?/, "", name)
    rest = name
    sub(/^[a-z0-9_]+/, "", rest)
    sum_head(rest)
    sub(/[^a-z0-9_].*/, "", name)
    if (name ~ /^host_/) host[count] = 1
    # bind_common in process_entry.lyr binds these five imports by name,
    # even when main never calls them in a direct Mac filter.
    if (name ~ /^(argc|arg_is|open_arg|select_output|process_exit)$/) stay(count)
    else if (name == "env" || name == "" || name == "main") stay(count)
    else named[name] = named[name] " " count
}

# C0 skips spaces, tabs, line endings and comments after a bar.
# Keep a pending bar across blank lines without changing the source.
sum && (waiting_bar || index($0, "|")) {
    variants = (waiting_bar ? "|" : "") $0
    sub(/\/\/.*/, "", variants)
    waiting_bar = variants ~ /[|][ \t\r]*$/
    for (i = split(variants, words, /[|][ \t\r]*/); i > 1; i--) {
        name = words[i]
        sub(/[^a-z0-9_].*/, "", name)
        if (name != "") named[name] = named[name] " " count
    }
}

# Split reachable declarations into fields a block at a time. Never split
# a line across blocks, and bound the copying even for a long declaration.
{
    pending = pending $0 "\n"
    lines[count]++
    if (length(pending) >= 512) flush_lines()
}

function flush_lines() {
    if (pending != "") block[++blocks] = pending
    pending = ""
}

END {
    if (failed) exit 1
    flush_lines()
    from[count + 1] = blocks + 1
    # A native unit with host_arg and host_open binds whole groups by name.
    # Keep their markers and signatures even if a probe calls only one of them.
    # Without that pair, host_ names can be ordinary helpers of a compiler.
    if ("host_arg" in named && "host_open" in named)
        for (i in host) stay(i)
    FS = "[^a-z0-9_]+"
    while (waiting) {
        i = waits[waiting--]
        for (j = from[i]; j < from[i + 1]; j++) {
            text = block[j]
            # A text ends on its line, so a lone quote in a comment opens none.
            gsub(/"([^"\\\n]|\\.)*"/, "", text)
            $0 = text
            for (k = NF; k; k--) if ($k in named) stay_named($k)
        }
    }
    for (i = 1; i < from[1]; i++) printf "%s", block[i]
    for (i = 1; i <= count; i++) {
        if (i in stays)
            for (j = from[i]; j < from[i + 1]; j++) printf "%s", block[j]
        else
            for (j = lines[i]; j; j--) print ""
    }
}

function stay_named(name, all, i) {
    for (i = split(named[name], all, " "); i; i--) stay(all[i])
    delete named[name]
}

function stay(i) {
    if (!(i in stays)) waits[++waiting] = i
    stays[i] = 1
}
