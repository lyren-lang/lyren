# Reading a dependent export independently

Can a second checker recover a typing error from the exported terms?
Sometimes. The most informative counterexample below has the **same bytes**
as a correct program.

This is a full-dialect experiment for
[#8198](https://github.com/lyren-lang/lyren/issues/8198).
No compiler command depends on its verdict. The rule sources were
[the format](../../../lyren/compiler/dependent/export.md) and
[chapter 12](../../../lyren/.x/spec/12-kernel.md), with small exports as
observations. The reader uses no checker code. Its implementation was frozen
before comparing it with faults in the producer. Agreement gives evidence
for the fragment. It cannot prove soundness.

## Reproduce in Bash at the repository root

Use a packed CLI with dependent export support. Set `lyr` to its path.
The local [package](.config.lyr) selects Full. The memory argument selects
the generator. The reader takes one unit on stdin.

```bash
set -eu
dir=.x/bench/replay
mkdir -p .work
u=$(mktemp -d .work/replay.XXXXXX)
"$lyr" build --memory 64 "$dir/check.lyr" --out "$u/check"

expect() {
  local code=0
  "$u/check" < "$2" || code=$?
  test "$code" = "$1"
}

expect 0 "$dir/small.txt"
expect 0 "$dir/seals.txt"
for change in 's/var 6/var 3/' 's/lconst 2/lconst 1/' \
              's/app 22 23/app 23 22/' '7s/key 0 2/key 0/' \
              's/def 21 24/def 21 27/' 's/end 30 4/end 30 3/'
do
  sed "$change" "$dir/small.txt" > "$u/change"
  expect 1 "$u/change"
done
sed 's/pi 6 4 4/pi 6 4 5/' "$dir/seals.txt" > "$u/change"
expect 1 "$u/change"
printf 'lyren export 1\nlevel\nend 1 0\n' > "$u/change"
expect 2 "$u/change"
```

The controls change a variable's key, lower a universe, swap the function
and argument, drop just the lambda's usage, create a forward reference,
miscount declarations and confuse distinct sealed types. All seven were
rejected. `seals.txt` is hand written. To regenerate the positive example
that supplied `small.txt`, run the following. A different export order needs
different edits, so the controls above use fixed bytes.

```bash
cat > "$u/small.lyr" <<'LYREN'
let env.core.(bool.(bool, true), num.(nat), universe.(type))
let once : ∀ (m @ 1 : nat) -> nat := | n -> n
let id := opaque | (a : type 0) (x : a) : a -> x
let b := id bool true
let u := type 1
LYREN
"$lyr" check --dependent --export - "$u/small.lyr" > "$u/unit"
expect 0 "$u/unit"
```

## What the reader checks

[wire.lyr](wire.lyr) checks the header, arity, decimal fields, backward
references and both trailer counts. It expects the producer's single spaces,
LF after each line and nonempty names. [judge.lyr](judge.lyr) checks each
declared type inhabits a universe, synthesizes the body's type and compares
them before making the closed judgment available to later declarations.
[shapes.lyr](shapes.lyr) builds a separate table of semantic types. A bound
variable counts outward from zero. Lookup weakens the type from its binding
site. Application substitutes the argument under the remaining binders,
shifting free indices to avoid capture.

The reader supports `def opaque lconst univ nat bool u32 true false num_nat
num_u32 key var pi lam app add mul`. It reports the **first** unsupported
opcode by name with exit 2, including unknown future opcodes. The other
opcodes in version 1 are all unsupported.

```text
ldef overload sum ctor sumgroup axiom
lvar lmax level usage schema sigma pair proj eff effrow
elim_sum elim_bool le elim_nat bound joint scaled refuted
refl path elim_path atom face pline papp transp side tube comp
glue equiv_line equiv glue_elem unglue
```

Exit 0 means all declarations checked. Exit 1 means malformed input or a
mismatch in this stricter fragment. Exit 2 also covers type-valued
applications, symbolic usages and exhausted traversal limits. Input read
failure or reaching 1 MiB gives 3. Treat any process failure or unexpected
output separately. The reader checks reachable terms from declarations.
It does not certify the types of unused scratch nodes or validate names.
Use canonical decimal fields. Constant levels must be below 4294967295.
The table has 100,000 visits, depth 96 and 30 variable positions for demand.
At the first unsupported instruction checking stops, including trailer checks.

### Questions left by the two texts

* **Which key belongs to a variable?** In `once` above the Pi uses key 3 and
  the lambda key 6. Their numbers differ but both use the same quantity.
  Comparing scope indices also handles a shared key in an inferred identity.
* **What does the optional usage reference point to?** The same export has
  `num_u32 1`, and replacing `@ 1` with `@ 0` in a constant function yields
  `num_u32 0`. Omission is distinct from both. In a declared polymorphic
  identity the Pi can have flags 0 and the lambda 2. Inferred erasure limits
  the body. Written quantities and braces participate in comparison.
* **How should use be reconstructed?** Chapter 12 bounds normal demand. Two
  bitsets track seen and repeated uses. An erased argument contributes none,
  a linear one its uses, an unrestricted one potentially many. Multiplication
  conservatively counts both factors as repeated. The export cannot recover
  source occurrences removed by reduction or annotations dropped on both sides.
* **Which universe and conversion rules suffice?** The chapter refers onward
  for levels. The export of `type 1` has result `type 2`. The prototype uses
  successor, maximum for Pi and exact level equality. This is a restricted
  choice. It has no general cumulativity, eta, neutral type applications or
  conversion by arbitrary evaluation. It can refuse a well-typed unit.
* **What survives sealing?** The export of `id bool true` retains two
  applications of an opaque declaration. The body is checked before sealing.
  A sealed type compares by declaration ID. A transparent alias keeps its
  type denotation. The fault comparison below tests what normalization loses.

## Corpus

```bash
git ls-files 'lyren/std/proof/*.lyr' 'tests/dependent/library/*.lyr' |
while IFS= read -r f; do
  case "$f" in */.config.lyr) continue;; esac
  if "$lyr" check --dependent --export - "$f" > "$u/unit" 2> "$u/err"; then
    code=0
    "$u/check" < "$u/unit" > "$u/result" || code=$?
    printf '%s\t%s\t%s\n' "$f" "$code" "$(cat "$u/result")"
  else
    printf '%s\tno-export\t%s\n' "$f" "$?"
  fi
done > "$u/results"
cut -f2- "$u/results" | sort | uniq -c
```

On Darwin arm64, with the dependent filter at `1bbf5c52e9` and each tracked
file requested separately, the 139 inputs split as follows.

| Inputs | Accepted | Unsupported | Rejected | No export (status 1) |
| --- | ---: | ---: | ---: | ---: |
| lyren/std/proof | 0 | 35 | 0 | 5 |
| tests/dependent/library | 0 | 41 | 0 | 58 |

First stops were 73 `lvar`, two `sum` and one `sigma`. For example,
the library's `range.lyr` had 15,537 nodes and 135 declarations and
`cantor.lyr` had 7,049 and 64. Both stopped at `lvar`. Some standalone
requests need preceding definitions and several fixtures deliberately
fail. No export gives no evidence about this reader.

## Replaying documented producer faults

After freezing the reader, use only isolated local copies of the producer.
The [shared fault table](../../../lyren/compiler/dependent/trusted.md#code-that-both-halves-use)
and [existing controls](../../../tests/compiler/evidence/shared.lyr) supplied
the mutations and examples. For each row start again with the same revision.
Join the dependent executable with the workspace tools and compile the private
copy with the packed bootstrap compiler and Darwin arm64 backend. With the
resulting executable in `producer`, the request for a source in `src` is

```bash
n=$(printf %s "$src" | wc -c | tr -d ' ')
printf 'E%s\n%s ' "$n" "$src" | "$producer" > "$u/export"
"$u/check" < "$u/export"
```

Every copy still exported `let x : nat := 42` identically. The unchanged
producer rejected all the negative inputs. Only complete exports with a
successful producer status entered the count.

| Single changed decision | Source or case below | Original | Reader |
| --- | --- | --- | --- |
| `arena.reject` ignores reason 38 | `let x : bool := 42` | E38 | producer failed, partial bytes |
| Same | `let start : bool := opaque 4` | E38 | unsupported `axiom` |
| `terms.below` always true | `let x : type 0 := type 0` | E38 | rejected |
| `syntax.fits_word` always true | `let far : u32 := 5000000000` | E70 | rejected |
| `syntax.compare_nat` returns the low-limb order | large levels | E38 | rejected |
| Same | `shared_case 0` | E38 | unsupported type application |
| `substitution.same_input` skips quantity comparison | transparent `z` | E37 | accepted |
| Same | opaque `z` | E37 | rejected |

The large-level case was `let far : type 1000000002 := type 2000000001`.
The transparent case was

```lyren
let z :=
  | (f : nat -> u32) -> f 1

let t := z (| (v @ 0 : nat) -> 7)
```

Replace the definition of `z` by
`let z := opaque | (f : nat -> u32) : u32 -> f 1` for the opaque case.
The transparent export contains just a numeral for the result of the call.
Removing `@ 0` in that source and running the unchanged producer yielded
byte-identical output. The opaque version preserved the bad application.

Four of five mutations had at least one rejected export. Across seven
complete exports there were four rejections, two unsupported and one
acceptance. This does not measure path, sum, order or arithmetic equality
faults outside the fragment.

## Size and cost

```bash
wc -l "$dir"/*.lyr
awk 'BEGIN {
  print "lyren export 1"
  for (i=0;i<5179;i++)
    printf "nat\nnum_nat 3\ndef %d %d n%d\n",3*i+1,3*i+2,i
  print "end 15537 5179"
}' > "$u/large"
for f in "$dir/small.txt" "$u/large"; do
  /usr/bin/time -l "$u/check" < "$f"
  /usr/bin/time -p bash -c 'set -e
    for i in {1..100}; do "$1" < "$2" > /dev/null; done' _ "$u/check" "$f"
done
```

The original run used 546 lines, 473 excluding blank and comment-only lines.
After Full formatting the same reader has 559 lines, 486 excluding those lines.
One local run on Darwin arm64 took 0.27 s for 100 fresh processes on the
small fixture and 0.47 s for the synthetic 15,537-node input. Peak resident
sizes in individual runs were 1,622,016 and 2,129,920 bytes. These timings
include startup and omit export. The synthetic input checks all 5,179
declarations. It gives no cost estimate for replaying unsupported proofs.
