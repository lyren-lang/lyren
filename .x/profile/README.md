# Profiles

Three tools find what to make faster in Lyren, Coda and Tono, and show whether it became
faster. They run on Linux x86-64 and need valgrind and GNU time. The methods come from
AITP (count instructions first, for each function its own cost, its calls and the cost of
one call), ox-content (equal output before any time, the least and the median of a time)
and agda-oxide (keep the raw files of a run).

| Tool | Question |
| --- | --- |
| [named.lyr](named.lyr) | How do I get a program whose functions have names? |
| [functions.lyr](functions.lyr) | Which function takes the work? |
| [compare.lyr](compare.lyr) | Is the new one faster, and does it still do the same? |

Build them with the `lyr` of a [boot](../../lyren/build/README.md#run-lyr):

```bash
lyr=$(cat .work/boot-path) p=.work/profile
mkdir -p "$p"
for tool in named functions compare; do
  "$lyr" build --dialect full .x/profile/$tool.lyr --out "$p/$tool"
done
```

## From a program to its functions

`named` takes what a boot made and a source: the name of a tool of the boot, a unit in S0
that ends in `.unit`, or a file in the full dialect. It writes the program and what
[origins](../../lyren/compiler/inspect/README.md) says of its unit.

```bash
install=$(dirname "$lyr")
"$p/named" "$install" "$p" optimize                      # Coda
"$p/named" "$install" "$p" lsp_check                     # Lyren
bash .x/join.sh tono/main.lyr > "$p/solver.unit"
"$p/named" "$install" "$p" "$p/solver.unit"              # Tono
"$p/named" "$install" "$p" .x/bench/awfy/towers.lyr      # A program of a user
```

Then callgrind counts, and `functions` gives a row for each function:

```bash
valgrind --tool=callgrind --dump-instr=yes --callgrind-out-file="$p/solver.cg" \
  "$p/solver" < "$input" > /dev/null
"$p/functions" "$p/solver" "$p/solver.cg" "$p/solver.names" 5
```

```text
Total 49,482,622
        Self  Share      Entries    Each   With calls  Function (most calls)
     4224768   8.5%        55140    76.6        31.9%  fuse (fails)
     2516570   5.1%        24015   104.7         5.1%  join
```

`Self` is the work of the function without the functions that it calls, and `With calls`
the share with them. A function that calls itself, or one that a tail call leaves, has
less in `With calls` than it causes. Coda writes light functions in the place of their
calls, so their work counts for the caller.

- Many entries that are cheap: ask the caller why it calls so often.
- Few entries that are dear: read the loop inside.
- A flat table: the next gain is in what is not needed at all, not in a function.

- Every function costs more than before, also those that did not change: Coda no longer
  knows a number that all of them get, most often the place of the memory. It knows that
  place if `main` has at most 20 blocks, since [embed](../../coda/graph/embed.md) then
  writes it into the start of the program. A `main` that grew past that made `optimize`
  28 % slower. Move a part of it to another function.

A run of a filter needs its input. The input of a stage is the output of the one before,
see [the stages](../../.agents/skills/lyren-profiling/SKILL.md#profile-the-toolchain-stages).

`optimize` can start other processes, and `named` gives it less memory than a boot does,
since valgrind does not run it with that much. It has the same code otherwise.

## Two versions

```bash
"$p/compare" "$old" "$new" 20 "$p/rows" "$input" ...
```

It first runs both with each input and stops with status 1 if the outputs differ. Then it
counts the instructions of one run each, and then both take turns, 20 times here. The
columns for milliseconds have the least time and the median in brackets.

1. Judge by the instructions. They are the same in each run and on each host with the
   same valgrind.
2. Look at the times as well. A division or a wrong guess at a branch counts as one
   instruction and takes longer. If the medians lie far above the least times, the host
   was busy, so only the least ones say something.
3. Keep a change that takes fewer instructions and no more time. Write the numbers,
   the revision and the input to a page under [bench](../bench/README.md).

A change to the passes of Coda changes each tool, so compare several of them, and also
the time of `optimize` itself and the [sizes](../tool_sizes.lyr).
