# Modules of proofs

A dependent file imports others at its top, as a file of the full dialect does:

```lyren
let env.core.universe.(type)
let env.std.(proof.path, proof.path.(symm))

let back : ∀ {a : type 0} {x y : a} -> x = y -> y = x :=
  | h -> symm h

let around : ∀ {a : type 0} {x y : a} -> x = y -> x = x :=
  | h -> path.trans h (back h)
```

`lyr check` and `lyr types` find the files of the modules and their imports. An import of
a module gives its name, here `path`, and one with a list gives the names in it, here
`symm`. A list can hold paths with lists of their own. A sum gives its constructors too.
A selection can give a name another one here, as in `let env.sorting.(occurs := count)`.
Modules and the words of `env.core` keep their names (E31).

- **One unit.** The [driver](../../cli/unit.lyr) puts the modules in front of the file, as
  for a program of the full dialect. Each ends with a header,
  `let env.module := env.std.proof.path`. The checker reads the joined unit, so the kernel
  sees every definition of every module.
- **Who may import.** `{pub}` gives a name to every module, `{super}`, `{package}` and
  `{env.package.a}` to those below the module that they name, and no scope to none (E26).
  See [chapter 18](../../.x/spec/18-interfaces.md) of the specification.
- **Package.** `env.package` is the package of the file. A file outside every package
  names the files beside it by `env` and their name, as in `let env.path.(symm)`.
- **Words.** `nat`, `refl`, `elim`, `type` and the others come from the
  [modules of `env.core`](../../.x/spec/17-library.md#declared-words). The checker knows
  them without a file, so such an import costs nothing. `lyr check` refuses a word
  without one (E67), and `lyr fix --dependent FILE` writes the imports that a proof lacks.
  A request to the checker itself does not ask for them.
- **Scope.** A module sees its own names and those that it imports. The same name can
  mean something else in another one. A name that nothing brings is unknown (E32), and
  one that has a second meaning in its module is a duplicate (E33).
- **Identity.** A name that is imported is the same constant. A definition computes in
  every module, and an [opaque](README.md#opaque-definitions) one in none.
- **Errors.** The checker stops after the first module that has one, since the later ones
  stand on it. The driver shows the error in the file that it belongs to.
- **Grammar.** The text of the file alone selects it. A file that imports a dependent one
  needs a mark of the dialect too, such as a `type 0`.

## Registered evidence

`let {pub} {two : 2 = 2} := refl` has two pairs of braces. The first
gives the name its scope. The second registers the definition for
[implicit arguments](implicits.md#registered-evidence). Omitting `{pub}`
keeps the witness in this module.

The checker visits registrations in source order before ordinary
declarations, following named dependencies in either pass. Only a checked
definition enters the list. A rule can use earlier registrations and its
named dependencies. An ordinary call can use a witness written below it.
The kernel checks the body and every inserted argument.

Closing a module saves its list with its names. Each closed module of
the joined unit contributes the witnesses whose scope reaches the caller,
even without a separate import of the name. An import never registers a
second copy. A local registration and a visible one from another module
have equal priority. Two declarations with the same spelling in different
modules count separately. See [PRF.MOD.017–041](../../.x/tests/evidence/units/registered.lyr).

### Who may register a proof

For `let {witness : holds token} := ...`, the module defining `holds`
and the one declaring the sum or opaque type `token` may register the
proof. With `holds (box token)` the type owner is the module of `box`.
For `holds u32` or a rule for every `a`, only the family owner qualifies.
In a third module, take the braces off the declaration and pass
`{h := witness}` at the call. See the [paired examples](../../.x/tests/evidence/units/owners.lyr)
and the [library diagnostic](../../../tests/dependent/library/foreign.lyr).

[The check](evidence.lyr) reads the application written after any
implicit binders. A transparent family can have reduced to an ordinary
function type by then. Each name in the application still points to its
checked value. An import, qualification or direct alias leaves that
value in the defining module. The end of the last checked module
separates its values from the current ones, even across
[requests](requests.md). A violation points to the registered name (E68).

This is a rule for written family applications. It does not recover a
family from a structurally equal claim, change conversion or settle ties
between two permitted witnesses.

## Assumption audits

For [chapter 48](../../.x/spec/48-mathematical-foundations.md#tracking-and-checking-trust),
ask about the entire graph, including private declarations. From
[the examples](../../../tests/dependent/library/transcript.txt), run

```sh
lyr types --dependent through.lyr
lyr types --dependent --allow-axioms env.postulate.law through.lyr
lyr check --dependent --allow-axioms root.one,root.another assumed.lyr
```

The first command fails at the imported axiom (E69). An allowlist names only
whole declarations, separated by commas, with no spaces. The last file uses
`root.name`. An import uses the full header path, even after a local alias.
These examples are outside every package. Each command authorizes only
that invocation, including its transitive imports. Every axiom declaration
needs permission, even when unused. The checker always rejects a missing
signature, a level value or a registered axiom. Search can use
a separately checked, registered lemma that depends on the axiom.

Both allowed commands print one tab-separated line per declaration, in check
order. The four fields are the qualified name, the checked type (including
hypotheses), the comma-separated set of axioms, and completed applications of
axiom schemas with their level arguments. A dash means none. An axiom lists
itself. The type has the same display budget as a hover. A schema use records
levels at the site of application, so a level bound there can remain symbolic
when a later declaration inherits the dependency. A mutual group shares the
dependencies of all its members. No entries are printed on rejection.

### Package policies

Inside a [package](../../std/build/README.md), list the permitted axioms in
its `.config.lyr`. For example, if `app/use.lyr` imports a lemma depending
on `admit` in `kit/law.lyr`, include the following field in **both** packages.

```lyren
let env.std.build.(package)

let {pub} project := package (axioms := ["env.deps.kit.law.admit"],)
```

Use the [module name](../../build/packages.md#modules) even for the file
under test. In a standalone package the member is `package`. Each child in
`packages` has its own list. Omitting `axioms` permits nothing. The driver
consults the package of the last file and that of each axiom declaration
in the unit. A grant in the former alone cannot authorize an unowned file.

```sh
lyr check --dependent app/use.lyr
lyr types --dependent --allow-axioms package app/use.lyr
lyr check --dependent --allow-axioms root.admit kit/law.lyr
```

The first command still rejects the axiom. The second explicitly selects
the package list. The third selects a subset by the names in the report.
The driver resolves `root.admit` against the module of the last file, so
`kit/twin.lyr` would need its own entry. An explicit list cannot extend a
package's grants. Outside packages, `package` grants nothing and explicit
names still work subject to any defining package's list.

`lyr pkg list` shows the [rows](../build/README.md) that `lyr pkg lock`
records. The [module tests](../../build/tests/modules.lyr) remove a grant
after planning and check both the new rejection and the stale lock.

### Verify a saved ledger

Run these commands in [the library examples](../../../tests/dependent/library/).
The imported axiom is still needed through the opaque lemma.

```sh
ledger=$(mktemp)
lyr types --dependent --allow-axioms env.postulate.law through.lyr > "$ledger"
lyr check --dependent --verify-ledger "$ledger" \
  --allow-axioms env.postulate.law through.lyr
lyr check --dependent --verify-ledger "$ledger" through.lyr
```

The first check succeeds silently. The second fails with E69. For a package
use `--allow-axioms package` on both commands to apply the current lists.
The two flags can appear in either order before the one source path.

The [driver](../../cli/proofs.lyr) checks the current unit and all its imports
before opening the saved file. Only a successful audit supplies the expected
bytes. Any difference, including a missing row, a different order, a changed
level or an extra byte after the final LF, fails the check. At the first
difference the diagnostic names the expected declaration and field, or
reports trailing bytes. For example, removing the dependency of
`root.consequence` gives `ledger differs at root.consequence (assumptions)`.
A missing or unreadable report has a separate diagnostic. Verification
writes no rows, on either success or failure.

This verifies the displayed ledger for the current inputs. Two proofs can
have the same report, and types use the same display budget as above.
Each audit [cross-checks both sets](trusted.md#cross-checking-dependencies)
against direct uses before printing. The two paths share name resolution
and proof selection.
The report carries no authority to admit an axiom or skip a body.

### Audit request

The driver sends `L` for an audit or `E` for an [export](export.md), then the
decimal byte count of the joined unit, LF, that unit, one space and the
policy. The unit, space and policy together take at most 1,048,575 bytes, as the
joined unit of a check does.
The space becomes the end marker for the source. A missing digit, LF or
space gives E69. An oversized count or payload gives E39.

Neither request accepts a checked prefix or uses the ordinary proof cache.
Each checks every body, including opaque ones, in one arena of 32 MB, and keeps all
proofs until the end, since the ledger follows them. So one budget of 320 billion steps
pays for all modules of the unit, where a check has as much for each of them. Longer inputs
leave less space for records. E39 names the limit that stopped it: no space for records, a source that is too
long, or no number left for a step of the kernel. [A declaration](memos.lyr) begins with at
least 1,000 numbers, however long the unit in front of it is.
The driver looks up a given imported file's policy at most once per audit.
Every invocation checks the unit again with the current permissions.
The ledger is an invocation report, not a serialized proof or an executable
interface. The tests repeat ordinary checks after a successful audit.

## Checked once

`lyr check` proves the modules one after the other, each in a
[process of its own](../../cli/proofs.lyr) and behind those that it stands
on. For each one that the kernel accepts it writes the whole unit into `.work/proofs`,
behind the SHA-256 of `lyr` and of the checker. The next check takes the module as
accepted if a file there has the same bytes, up to the last module, and names the
same two programs. The name of that file is only a hash, so it counts for nothing.

Each invocation of the native checker shares one
[fuel budget](../backends/native/README.md#exhausted-fuel) across its
declarations. E39 reports that limit in B0 instructions, including the
cost of records that native lowering fuses. It keeps all four fractional digits
when [Coda](../../../coda/machine/budget.lyr) prints a fraction of a billion
steps. Wall time alone cannot identify the limit. The last complete progress
mark locates the last declaration reached. It may have consumed only part
of the budget. Check independent groups in separate modules to give each
check its own budget. Export and audit check the whole unit afresh and can
reach a different limit, such as the space for proof records.

For both `check` and `types`, the [driver](../../cli/proofs.lyr) looks for missing
core imports in each file when checking it. The full parser sees the current file
and the headers of earlier modules. This preserves a module name like `path`
that also spells a core word. Repeating all earlier bodies here could put the
tree over a parser limit and hide E67 in a small final file. See
[`wide_proof`](../../build/tests/single.lyr). The kernel still receives the joined
unit. Audits still check words over the entire unit.

The checker reads an accepted module again, but not the proofs in it. Of a
[theorem](README.md#opaque-definitions) it reads the statement up to the next
declaration. Every other definition can compute in a type, so it elaborates that one
again, and the kernel does not.

| Three modules with 3.7 KB, one theorem about groups in the last | Time of the checker |
| --- | --- |
| All of them, first check | 0.18 s |
| The last one behind two accepted modules | 0.01 s |

- **Trust.** Whoever can write into `.work` can claim a proof, as with every cache of the
  driver. Delete `.work/proofs` to see all proofs again.
- **Errors.** The first module with an error ends the check.
- **No header of your own.** A file that closes a module itself, as in
  `let env.module := NAME`, is refused (E26). So it cannot pass for an accepted one.

[proofs.lyr](../../cli/proofs.lyr) sends `K`, a decimal byte count and LF before
the request letter. Zero asks for a check from the beginning. A positive count
includes the LF after the last accepted header, before any whitespace or
comments in the next file. Only the driver knows which proofs already passed.
[The filter](executable.lyr) checks the boundary before it omits any proof.
Missing digits, a missing LF or a cut outside a header boundary give E26.
A count above 1,048,575 gives E39.

The header starts a line with `let env.module := env.` and its path ends
on the same line. A dot on the next line cannot extend the path. In
`let env.modulex`, the whole name `modulex` is an import. If no module
has that name, the checker reports E32 there.

[modules.lyr](modules.lyr) keeps the names of one module at a time in the buckets of the
arena. A header moves them into a record of the module, so a lookup never meets the names
of another one. The [cases](../../.x/tests/evidence/units/modules.lyr) pin the scopes.

A program with imports is not specialized yet: `lyr exec` and a build take a proof file
that imports nothing.
