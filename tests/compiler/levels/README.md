# Level case replay

Suite 46 checks the [level cases](../../../lyren/.x/tests/types/levels/README.md)
of [universe schemas and conversion](../../../lyren/.x/spec/11-levels.md)
with the [dependent checker](../../../lyren/compiler/dependent/).
[replay.lyr](replay.lyr) builds the same CLI filter as the
[acceptance rows](../evidence/README.md#usage-annotations): the grammar
scan, the checker core, the specializer and the CLI entry, compiled by the
[wide compiler](../../../lyren/bootstrap/c0/core/README.md#units-with-more-tokens).
[cli.lyr](../evidence/cli.lyr) builds it once for both sets of cases.
[binders.lyr](../evidence/binders.lyr) supplies the helpers that run it.
The [natural indices](../evidence/indices.lyr) run in a child so their
large inputs and exports leave room for the level shards in the parent.

Before the corpus replay, request D checks the level diagnostics for
nested inputs, first components and flat tuples at the 32-node limit.
At depth 31, a 117-digit closed level still fits when printed alone.
For two levels with different leading digits followed by 120 zeros,
the focused previews would coincide. The diagnostic gives the
[differing digit](../../../lyren/compiler/dependent/paths.md#reading-a-long-equality-error)
at position 121 from the right and its expected and actual values.
It also distinguishes a later input from the result after a common prefix
of arrows. The prefix may use the leading type parameter under different
names. A free variable with the same spelling must stop the comparison.
When the hidden mismatch is against a primitive or a constant universe,
the reply identifies the parameter by role. In particular, a parameter
named `nat` and the primitive `nat` can differ.
The longest inline signature uses the parameter at 1,024 inputs.
Two groups of 512 on one side must agree with a single group on the
other. Changing just the result to `bool` must report E38 after 1,025
inputs, counting the leading type parameter.
These controls have no case IDs and do not enter the level listing.

[reader.lyr](reader.lyr) reads each shard as data and runs nothing. It
takes line comments and products of the family's shape, token by token.
It decodes a plain string without escapes, holes or line breaks and a raw
multiline string of printable text without quotes as
[lyren/syntax/text.lyr](../../../lyren/syntax/text.lyr) does. Both may hold
symbols such as `∀`. Anything else
stops the replay with the shard, the line and the reason. So does a case
whose fields disagree with its phase or source: a pending case with a
source or a finding, an accepted one without a type, or a context other
than the type that the last declaration is written with. The shared
[case reader](../../../lyren/.x/runner/cases.lyr) admits no claim of a
checked phase yet, so this adapter keeps its own reader for the family.

The replay sends each source to the filter with request byte T and
words its verdict as the case words the expected one. The
[full Lyren reader](replies/replies.lyr) checks complete LF-terminated
records. Codes and offsets use the checker’s decimal spelling, with no
leading zeros or wraparound. A diagnostic can point just past the last
byte of the source. A fact must point inside it.

- `accepted: <type>` needs exit status 0 and `D` followed by the checked
  occurrences. The type is the one printed for the program's last
  declaration, the interface a client sees. Exactly one fact must give
  that offset and it must spell the declaration’s name.
- `rejected E<code> at <source> on line <n>: <message>` needs exit status
  1 and one diagnostic `E<code>@<offset>`. The source is the name at the
  offset or a single UTF-8 scalar there, and the message is the rest of
  the line, left out when the checker prints none.
- `blocked E39 at ...` is the same for E39, the checker's code for a
  source, arena or depth limit. A check stopped by a limit is incomplete,
  as [the checking boundary](../../../lyren/.x/spec/11-levels.md#checking-boundary)
  requires, so E39 never counts as a rejection. A limit found while
  checking the last declaration reports `at the end of line <n>`.
- A trap, any other exit status or output on stderr fails the replay.

The two verdicts must be equal, so a case pins which rule fired, where,
which levels it compared and how an accepted interface prints. A pending
case is listed without a run. A mismatch shows both verdicts:

```text
TYP.LEVEL.002 levels_cycle
  expected: rejected E38 at type on line 1: Expected type u, found type (u + 1).
  observed: rejected E38 at type on line 2: Expected type u, found type (u + 1).
```

Every serial from TYP.LEVEL.001 to `level_count` must name one case, and
each legacy id only one. A case that names a neighbor must follow that
scenario. The replay writes each id, its legacy id if any, and its
verdict to `levels-listing` in its directory. It never chooses a program
or an answer by id.

## Controls

In TYP.LEVEL.019, `large` and `other` each apply a step 256 times.
Twelve blocks on each side give 3,072 nested inputs.
The [comparison](../../../lyren/compiler/dependent/trusted.md#comparing-two-binders)
and [kernel](../../../lyren/compiler/dependent/kernel.lyr) now both handle
the original depth of 512. [Suite 35](../evidence/rows.lyr) checks equality
through 3,072 inputs built in blocks of 64 or 256.
On `37156c2164` the 1,024 and 1,536
cases with larger blocks passed conversion but ran out of stack in kernel
formation at the end of the source. Now only one frame waits for each
domain check. Changing the innermost input requires E38 at x in either
construction. With `a -> u32` or `a -> a` the inputs decide conversion.
Suite 35 also checks `a -> (u32 -> u32)`, `a -> (nat, usage)` and
`a -> (u32 -> (u32 -> u32))`. Substitution keeps the inner type when
both sides use the same step. TYP.LEVEL.019 builds `a -> (u32 -> u32)`
twice. Each side keeps its own result arrow. Comparing those arrows
must wait for the inputs, so conversion stops at `same` on line 26.

The [constant result checks](replay.lyr) build two independent blocks
of 256 arrows returning `type 1000000000`. The offsets have equal digits
in different records. At depth 3,072 the two types agree. Changing only
the innermost input gives E38 at that depth. The other controls distinguish
two constant levels in a pair and two level variables in a function.

Each of these changes made the replay fail as shown.

| Change | Failure |
| --- | --- |
| Removing the 40-call reserve while comparing the 3,072 nested function types of levels_fuel | TYP.LEVEL.019 ends the checker without an answer |
| Comparing universes in one direction only, which makes them cumulative | TYP.LEVEL.004 accepted |
| Shifting a maximum as if it were a single level | TYP.LEVEL.012 rejected |
| Reading E39 as a rejection in the replay | TYP.LEVEL.019 rejected instead of blocked |
| Another interface for successor_schema | TYP.LEVEL.022 shows both types |
| Another line for the finding of levels_cycle | TYP.LEVEL.002 shows both lines |
| A second TYP.LEVEL.001 | `TYP.LEVEL.001 repeats a serial` |
| A second legacy id self_typed | `TYP.LEVEL.023 repeats a legacy id` |
| An adjacent case named as a neighbor | `TYP.LEVEL.022 stands next to no earlier scenario` |
| TYP.LEVEL.063 in place of TYP.LEVEL.062 | `no case has serial 62` |
| The last case of boundary.lyr left out | `the level family has another count` |
| A shard name without its file | `lyren/.x/tests/types/levels/universe.lyr errno 2` |
| `status := pass` for a pending case | `constraints.lyr:19: expected inferred` |
| An empty context for levels_successor | `universes.lyr:21: context is the type of the last declaration` |
| `\n` in a message | `universes.lyr:38: a plain string has no escape, hole or line break` |
| A raw line indented by 2 under a closing indentation of 4 | `universes.lyr:14: a raw line starts with the closing indentation` |
| The comma after a legacy id left out | `universes.lyr:9: expected ,` |
| An inferred type for pending levels_reflect | `constraints.lyr:19: expected )` |
| No level parameter for an eligible name | TYP.LEVEL.073 rejected E32 at u instead of accepted |
| No name reserved by a binder of the signature | TYP.LEVEL.077 rejected E38 at the clause instead of E32 at u |
| Checking a binder's reserved name before its own domain | TYP.LEVEL.078 rejected E38 at the clause instead of E32 at u |
| No level parameter for a clause's own inputs | TYP.LEVEL.082 rejected E32 at u instead of accepted |
| Inserting levels while a clause's body checks | TYP.LEVEL.084 accepted with a level v instead of E32 at v |
| Deriving a path type one level above its carrier in the kernel | TYP.LEVEL.008 rejected E38 at paths |
| Giving `refl` the expected path type in the checker | TYP.LEVEL.100 rejected by the kernel, E38 at distinct instead of refl |
| Comparing the endpoints of paths without their carriers | TYP.LEVEL.103 accepted |
| Counting no endpoint in a type that is a value | TYP.LEVEL.098 accepted |
| Giving a pair type the universe of its domain in the checker | TYP.LEVEL.007 rejected E38 at the pair type |
| The same in the kernel | TYP.LEVEL.007 rejected E38 at pairs |

The paths of the reader's refusals start with lyren/.x/tests/types/levels/.

## Run on Apple silicon

Build the CLI filter with the wide compiler, then send a source after its
request byte.

```text
bash .x/join.sh lyren/compiler/dependent/{dialect,arena,syntax,terms,faces}.lyr \
  lyren/compiler/dependent/{substitution,arithmetic,monomials,factor_keys,products,composition}.lyr \
  lyren/compiler/dependent/{transport,glue,rows,kernel{,_paths,_sums},higher}.lyr \
  lyren/compiler/dependent/{kernel_{glue,ends,uses,calls},projections}.lyr \
  lyren/compiler/dependent/{calls,uses,numbers,paths}.lyr \
  lyren/compiler/dependent/{univalence,modules,pairs,sums}.lyr \
  lyren/compiler/dependent/{nested{,_maps,_inductions},groups,written_rows,check}.lyr \
  lyren/compiler/dependent/{solutions,evidence,implicits}.lyr \
  lyren/compiler/dependent/{signatures,declarations,facts,display_rows,display}.lyr \
  lyren/compiler/dependent/{specialize,executable}.lyr > cli.lyr
# c0_wide, lower and ld the unit, then:
printf 'Tlet observed : type 1 := type 0' | ./cli
```

On darwin-01 a replica of the suite whose `build` links Mach-O objects
with the system linker took 1.0 s of user time and 3.1 s in all,
including the compilation of the CLI filter and the checks of 76
sources.
