# Read a unit of S0 and write it with its smallest functions as ones that C0 calls.
# .x/join.sh starts this for a list with the line --called.
#
# C0 writes a small function in the place of each call, see "Copies of small functions"
# in lyren/bootstrap/c0/core/calling-convention.md. That takes 14 instructions for each
# word that a unit reads, where a call takes one. It copies none that does something
# before it loads its inputs. So each function of a single line that gives a u32 and
# starts with get, get4, put, put4 or load_word adds to 0 here. One that starts with
# load_word reads the word itself. Coda drops the sum and writes them in the place of
# their calls again. Every line keeps its number.

# The line in front waits, since only an empty line shows that a clause ends there.
{
    if (held != "" && $0 == "") front = held
    if (NR > 1) print front
    held = ""
    if (name != "" && match($0, /^  [|] [a-z0-9_ ]+ -> /)) {
        head = substr($0, 1, RLENGTH)
        body = substr($0, RLENGTH + 1)
        if (body ~ /^load_word [a-z0-9_]+ [^>]*$/) body = read_in_place(body)
        else if (body !~ /^(get4?|put4?) [(]/ || !word) body = ""
        if (body != "") held = head "0 + " body
    }
    front = $0
    name = ($0 ~ /^let [a-z0-9_]+ : .* :=$/ ? $2 : "")
    word = / -> u32 :=$/
}

END { if (NR) print (held != "" ? held : front) }

# Turn load_word b place into get4 (b, place). A place is a word or in parentheses.
function read_in_place(body, arena, i, c, depth) {
    sub(/^load_word /, "", body)
    arena = body
    sub(/ .*/, "", arena)
    body = substr(body, length(arena) + 2)
    for (i = 1; i <= length(body); i++) {
        c = substr(body, i, 1)
        if (c == "(") depth++
        if (c == ")") depth--
        if (c == " " && !depth) break
    }
    return "get4 (" arena ", " substr(body, 1, i - 1) ")" substr(body, i)
}
