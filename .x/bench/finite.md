# Does the proof use the function that ran?

[This experiment](https://github.com/ubugeeei-prod/lyren/issues/8195) uses
the same checked [tree](../../lyren/elaborate/tree.lyr) for evaluation and
[translation](finite.lyr). The translator runs outside the trusted path.
Nothing here authorizes a build to erase a check or to assume a theorem.

For a pure function on booleans or on a local sum with two to eight
nullary constructors, one unconditional arm must map each constructor to
a constructor of that type. The arrow must be written. The translator
reads the parser's synthetic match for those clauses. It reorders the
results by the input constructors' declaration order and emits an
eliminator. It gives the subject the fixed name `flip` and a user sum
the names `color`, `c1`, `c2`, etc. The only other function allowed
after it is the observation harness `main`. No user expression is copied
into the proof.

## Results

Darwin arm64, full dialect and dependent checker. Each tuple below comes
from evaluating every input in order, then checking the same tuple as
pointwise equalities by reflexivity. Native execution also returned each
tuple. The local Darwin build used the generator fallback after the
packed Coda optimizer refused the request. The law is in the dependent dialect and uses elimination on the
input, since a variable need not reduce to a constructor.

| Subject | Inputs | Outputs | Twice is the identity |
| --- | --- | --- | --- |
| Boolean flip | false, true | true, false | yes |
| Change only the true arm | false, true | true, true | E37 |
| Traffic lights | red, yellow, green | green, yellow, red | yes |
| Library list and patch | false, true | true, false | yes |
| Library sign | negative, positive | positive, negative | yes |

A deliberately wrong translation of Boolean flip to identity still
proves the law. The pointwise comparison rejects it with E38. The law
alone cannot validate the translation.

## Standard library

At `b21fcb76c9` the full-dialect packages under `lyren/std` contained
4,938 top-level library clause definitions. **Three accepted, zero
rejected, 4,935 unsupported.** The evaluator, native execution and
dependent pointwise equalities agreed for all three candidates. All three
passed the involution law. A rejected result would require a candidate
that reaches checking and fails. A failed parse or tool run aborts the
count.

The unit counted is a top-level declaration whose right side is a
clause group (tree kind 12), including private helpers and type-level
functions. A line break in a signature makes no difference. This leaves
out imports, aliases, builtins without bodies, local definitions, nested
callbacks, configuration files, and packages in other dialects. The
recipe follows the nearest explicit dialect setting in this checkout.
It separates examples and tests by path. All 295 source files parsed
without repairs.

| Source | Files | Clause definitions | Candidates |
| --- | ---: | ---: | ---: |
| Library | 264 | 4,938 | 3 |
| Tests | 16 | 204 | 0 |
| Examples | 15 | 77 | 0 |

The first applicable exclusion in the library was an unsupported
scope (120), an inferred signature (43), an arrow outside the plain
unary fragment including effects or complex types (4,205), an input
outside Boolean or a local finite sum (543), or a different result
type (24). Catalogue mode screens syntax only. It cannot accept a law.
For each candidate below, extract its complete declaration with the
necessary types and run the checker and evaluator again. This experiment
does not translate a linked library.

## Repeat from the repository root

In Bash set `lyr` to the absolute packed driver path and `t` to its
workspace tools. Use only images from these local filters. As with the
other [filter recipes](../../lyren/elaborate/README.md#run-the-filters-by-hand),
the verdict and image must come from one run. A verdict line alone
cannot establish that association.

```bash
set -eo pipefail
mkdir -p .work
u=$(mktemp -d "$PWD/.work/finite.XXXXXX")
"$lyr" build --dialect full .x/bench/finite.lyr --out "$u/finite"
lib=$PWD/lyren/std/next
cd "$u"
cat > flip.lyr <<'LYR'
let env.core.bool.(bool, false, true)

let flip : bool -> bool :=
  | true  -> false
  | false -> true

let main := | () -> (flip false, flip true)
LYR
sed 's/true  -> false/true  -> true/' flip.lyr > changed.lyr
cat > turn.lyr <<'LYR'
let lamp := (
  | red
  | yellow
  | green
)

let turn : lamp -> lamp :=
  | red    -> green
  | green  -> red
  | yellow -> yellow

let main := | () -> (turn red, turn yellow, turn green)
LYR
for pair in list:flipped text/patch:flip; do
  file=${pair%:*}
  op=${pair#*:}
  {
    head -2 flip.lyr
    sed -n "/^let $op : bool -> bool :=$/,/^$/p" "$lib/$file.lyr"
    echo "let main := | () -> ($op false, $op true)"
  } > "${file##*/}.lyr"
done
sed -n '/^let {pub} sign :=/,/^$/p; /^let {pub} turned :/,/^$/p' \
  "$lib/num/u128.lyr" > sign.lyr
echo 'let main := | () -> (turned negative, turned positive)' >> sign.lyr

prepare_tree() {
  "$lyr" check --dialect full "$1.lyr"
  printf I | cat - "$1.lyr" | "$t/lsp_parse" > tree
  printf C | cat - tree | "$t/lsp_check" > checked
  printf C | cat - checked tree | "$t/lsp_settle" > verdict
  grep -qx accepted verdict
}
observe_table() {
  prepare_tree "$1"
  cat verdict tree | ./finite > "$1.model"
  printf E | cat - checked tree | "$t/lsp_settle" > solved
  printf L | cat - tree solved | "$t/next_run" | "$t/next_observe" > actual
  grep -Fx "entries 0 body - drops - value ($2)" actual
  test "$("$lyr" exec --dialect full --native "$1.lyr")" = "value ($2)"
  cp "$1.model" points.lyr
  shift 2
  for equation in "$@"; do
    echo "let at_${equation%% *} : flip $equation := refl" >> points.lyr
  done
  "$lyr" check --dependent points.lyr
}
for src in flip list patch; do
  observe_table "$src" 'true, false' 'false = true' 'true = false'
  cmp flip.model "$src.model"
done
observe_table changed 'true, true' 'false = true' 'true = true'
observe_table turn 'green, yellow, red' 'c1 = c3' 'c2 = c2' 'c3 = c1'
observe_table sign 'positive, negative' 'c1 = c2' 'c2 = c1'
```

Keep the same directory and shell for the laws and controls.

```bash
cat > twice <<'LYR'
let twice := | (x : bool) : flip (flip x) = x ->
  elim (| (s : bool) -> flip (flip s) = s) refl refl x
LYR
cat flip.model twice > proof.lyr
"$lyr" check --dependent proof.lyr
sed 's/bool/color/g' twice > sign.law
cat sign.model sign.law > proof.lyr
"$lyr" check --dependent proof.lyr
sed 's/refl refl/refl refl refl/' sign.law > turn.law
cat turn.model turn.law > proof.lyr
"$lyr" check --dependent proof.lyr
expect_error() {
  if "$lyr" check --dependent proof.lyr > finding 2>&1; then return 1; fi
  grep -F "error[$1]" finding
}
cat changed.model twice > proof.lyr
expect_error E37
sed 's/) true false x/) false true x/' flip.model > wrong.model
cat wrong.model twice > proof.lyr
"$lyr" check --dependent proof.lyr
echo 'let point : flip false = true := refl' >> proof.lyr
expect_error E38
```

## Unsupported inputs

The fragment has no machine arithmetic, failure, effects or recursion.
In the same shell, each of these must pass full checking and leave no
translated bytes. Never run the recursive example.

```bash
cat > effect.lyr <<'LYR'
let env.core.(effect.(log), bool.(bool, false, true))
let flip : bool -> bool / log :=
  | true -> (log "hit"; false)
  | false -> true
LYR
cat > fallible.lyr <<'LYR'
let env.core.(effect.(fail), failure.(oom), bool.(bool, false, true))
let flip : bool -> bool / fail oom :=
  | true -> fail (oom ())
  | false -> true
LYR
cat > recursive.lyr <<'LYR'
let env.core.(effect.(diverge), bool.(bool, false, true))
let flip : bool -> bool / diverge :=
  | true -> flip false
  | false -> flip true
LYR
cat > wrapping.lyr <<'LYR'
let env.core.num.(u32)
let bump : u32 -> u32 := | n -> n + 1
LYR
for src in effect fallible recursive wrapping; do
  prepare_tree "$src"
  if cat verdict tree | ./finite > model; then exit 1; else test "$?" = 2; fi
  test ! -s model
done
if ./finite < tree > model; then exit 1; else test "$?" = 1; fi
test ! -s model
```

For a size check, name the constructors v0 through v(n−1), write the
arms in reverse order, and send each vi to v((i+1) mod n). For n from
two through eight the evaluator and all 35 pointwise proofs agreed.
A variable identity, a wildcard default, a payload pattern and a
guarded arm each gave status 2.

The model makes no claim about hidden state, costs or divergence.
Structural recursion and an independently checked correspondence for
infinite domains remain open.

## Recount from the repository root

Keep `u` and `t` from the run above. Return to the repository root.
The index includes one file record even for a module with no clauses.
Inspect any change to the candidate list before updating the counts.

```bash
set -eo pipefail
full_source() {
  local dir=${1%/*}
  while test "$dir" != lyren/std; do
    if test -f "$dir/.config.lyr" &&
        grep -q 'dialect :=' "$dir/.config.lyr"; then
      grep -q 'dialect := full' "$dir/.config.lyr"
      return
    fi
    dir=${dir%/*}
  done
  return 1
}
git ls-files 'lyren/std/*.lyr' | while read -r path; do
  case $path in */.config.lyr) continue ;; esac
  full_source "$path" || continue
  case $path in
    */examples/*) group=example ;;
    */spec/*|*/spec.lyr|*_spec.lyr) group=test ;;
    *) group=library ;;
  esac
  echo "$group file $path"
  { printf catalogue; printf I | cat - "$path" | "$t/lsp_parse"; } |
    "$u/finite" | awk -v g="$group" -v p="$path" '{print g, $1, p, $2}'
done > "$u/index"
cut -d' ' -f1-2 "$u/index" | LC_ALL=C sort | uniq -c
grep ' candidate ' "$u/index"
cat > "$u/expected" <<'ROWS'
library candidate lyren/std/next/list.lyr flipped
library candidate lyren/std/next/num/u128.lyr turned
library candidate lyren/std/next/text/patch.lyr flip
ROWS
grep ' candidate ' "$u/index" | cmp "$u/expected" -
```

An inferred definition, a multi-line arrow, a machine integer, a
different result type, and a function on a sum with a payload exercise
separate paths through the inventory. These inputs need only parse.

```bash
cat > "$u/shapes.lyr" <<'LYR'
let env.core.(bool.(bool, false, true), num.(u32))
let box := (| empty | holds u32)
let invert :
  bool -> bool :=
  | false -> true
  | true -> false
let inferred := | (x : bool) -> x
let word : u32 -> u32 := | x -> x
let other : bool -> u32 := | _ -> 0
let keep : box -> box := | x -> x
LYR
cat > "$u/classes" <<'ROWS'
candidate invert
inferred inferred
domain word
result other
domain keep
ROWS
{ printf catalogue; printf I | cat - "$u/shapes.lyr" | "$t/lsp_parse"; } |
  "$u/finite" | cmp "$u/classes" -
```
