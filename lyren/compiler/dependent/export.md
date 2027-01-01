# Minimal Export (`lyren export 1`)

[export.lyr](export.lyr) emits the checked terms and claims of a dependent
unit in a minimal, self-contained format intended for independent checkers
(see `tests/soundness/sources/small_kernels.md` and `lean.md`). It reads the
checked arena without mutating it and requires no changes to `kernel.lyr`.

## CLI

```sh
lyr check --dependent --export out.txt file.lyr
lyr check --dependent --export - file.lyr
lyr check --dependent --allow-axioms package --export out.txt file.lyr
```

`--export PATH` (or `-` for stdout) checks the full unit and its imports from
scratch under the active `--allow-axioms` policy without trusting `.work/proofs`.
Nothing is written if checking or import validation rejects the unit.

Numerals and level offsets are printed in full, most significant digit
first. The exporter records the way back to lower limbs in the unused
variable ID slots of limb records in its side buffer. Each numeral
rewrites its own links before printing. This keeps stack use constant
even when two large numbers share a long suffix of the limb list.

## Framing and DAG Order

- Line 1 is `lyren export 1`.
- Each subsequent line before the trailer defines a single node with implicit
  1-based ID `1, 2, ..., N`.
- Every node ID referenced on line `k` is strictly `< k`. `0` denotes an
  absent optional child (empty face, absent payload, absent given proof, or
  identity equivalence line).
- The final line is `end <node_count> <decl_count>`, where `<node_count>` is
  `N` and `<decl_count>` is the number of top-level declarations emitted
  (`def`, `ldef`, `overload`, `sumgroup`, `opaque`, `axiom`).
- No arena byte addresses, base-`10^9` numeral limbs, parser/elaborator
  records, saved calls (`32`), or derivable typing proofs appear in the output.
- Declaration names are single non-whitespace tokens (or `_` when anonymous)
  and are informational only; all references use integer node IDs.

For `pi`, `lam` and `sigma`, visit the domain, key and body in that order.
For binary nodes, visit the left child before the right. The optional
proof of a `bound` contributes ID zero when absent. A polynomial sum
visits its scaled product before the remaining terms.

These records have no variable ID. That slot holds the previous pending
record and two low bits of its aligned address distinguish the child to
resume. While visiting the right child, the node slot holds the left ID.
No child can refer to its parent in the checked DAG. On return, replace
the temporary ID with the ID of the completed node. A chain of `bound`
and `joint` nodes can then use the same constant stack space as a single
addition. See the [deep order proof](../../../tests/compiler/evidence/theorems.lyr)
and [nested binders](../../build/tests/export.lyr).

## Node Opcodes

### Declarations

- `def <ty> <val> <name>` — transparent definition
- `ldef <val> <name>` — level definition
- `overload <split> <ty1> <val1> <ty2> <val2> <name>` — two-arm overload
- `sum <params> <ty> <name>` — inductive family declaration
- `ctor <sum> <ty> <name>` — constructor of `<sum>`
- `sumgroup <n_sums> <s1>... <n_ctors> <c1>...` — closes a mutual sum group
  (all `sum` lines precede all `ctor` lines)
- `opaque <ty> <val> <name>` — opaque definition with checked proof term
- `axiom <ty> <name>` — authorized axiom

### Levels, Universes and Primitives

- `lconst <n>`, `lvar <key> <shift>`, `lmax <a> <b>`, `univ <level>`, `level`
- `u32`, `bool`, `true`, `false`, `nat`, `usage`
- `num_u32 <decimal>`, `num_nat <decimal>` (unpacked decimal digits)

### Binders, Terms, Pairs and Effect Rows

- `key <flags>` or `key <flags> <usage>` — binder key (`flags`: bit 0 braces,
  bit 1 zero-inferred)
- `var <key>` — variable occurrence referencing `<key>`
- `app <fn> <arg>`, `pi <key> <dom> <cod>`, `lam <key> <dom> <body>`,
  `schema <key> <body>`
- `sigma <key> <dom> <cod>`, `pair <fst> <snd> <ty>`, `proj <pair> <0|1>`
- `eff <code> <payload_or_0>`, `effrow <res> <n> <e1>...`

### Sums, Booleans and Arithmetic

- `elim_sum <target> <n_motives> (<sum> <motive>)... <n_methods> <method>...`
- `elim_bool <motive> <false> <true> <target>`
- `add <a> <b>`, `mul <a> <b>`, `le <a> <b>`,
  `elim_nat <motive> <zero> <step> <target>`
- `bound <order> <given_or_0>`, `joint <a> <b>`, `scaled <a> <b>`,
  `refuted <motive> <proof>`

When instantiating a function type, a `path` carrier can become an order
(`le`). Check both endpoints at that order. They then convert as
[proofs of the same order](numbers.md), even if they were bare applications
or projections in the generic type. A `bound` retains the original proof
for checking. A missing path endpoint cannot serve as a proof.

### Cubical Paths, Composition and Glue

- `refl <x>`, `path <carrier> <left> <right>`,
  `elim_path <motive> <base> <path>`
- `atom <dim_key> <0|1> <rest_or_0>`, `face <atom_or_0> <rest_or_0>`
- `pline <dim_key> <face_or_0> <body>`, `papp <path> <left> <right> <r_or_0>`
- `transp <line> <face_or_0> <val>`, `side <face_or_0> <val> <rest_or_0>`,
  `tube <dim_key> <sides_or_0>`, `comp <ty> <tube> <base>`
- `glue <base_ty> <sides_or_0>`, `equiv_line <t> <line_or_0>`,
  `equiv <t> <f> <g> <s> <c> <d>`, `glue_elem <base> <ty> <sides_or_0>`,
  `unglue <elem> <base_ty> <sides_or_0>`
