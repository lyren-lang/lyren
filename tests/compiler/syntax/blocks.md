# Block tests

Two programs of the [syntax tests](README.md) check
[the layout of sequences](../../../lyren/.x/spec/03-syntax.md#layout-of-sequences).
[blocks.txt](blocks.txt) holds sources with blocks beside their explicit forms,
and [blocks.lyr](blocks.lyr) reads them on standard input. Each such
source gives the tree of its explicit form, with LF and with CRLF, and keeps
that tree through its layout, which is written out too unless the source is
its own layout. The sources marked `broken` must recover with the trees written
beside them. They have a line at the column of no step, a missing body, a `let` without
a step behind it, a stray semicolon, or a bar, a pipe or a body further left
than what it continues. The tree of such a line shows the column to reach and
holds what stands there. The program itself writes the sources with tabs, one
with columns above 255, and a bar in the hole of a string, which must not take
the column of a bar that the arena held before. Two sources start with
a bar or a handler, so the first token has no predecessor. A handler behind
a step follows the implicit semicolon, while the `with` behind a subject
starts its arms. The summary, such as
`blocks: 27 programs read as their signs, 26 recovered`, must have the numbers of
the lines that start a case, which the runner counts. Each kind of token that
starts no step has a line here that fails without its rule.

A second run reads [unclosed.txt](unclosed.txt), whose sources lack a closing sign.
Their trees were written by hand from the
[rules for such groups](../../../lyren/syntax/unclosed.md). Each keeps the steps, clauses and
elements behind the group, and has no other missing node or error.

A third run reads [steps.txt](steps.txt), whose steps and fields have
[missing or misplaced separators](../../../lyren/syntax/steps.md).
A missing separator leaves a missing node. A misplaced sign stays an
error between the elements. Ambiguous pairs keep their first reading.

A fourth run reads [ungrouped.txt](ungrouped.txt). A missing `let` leaves
one error on its own declaration, even after an import. An argument, a
continued signature, a group and a clause head keep their original trees.
Other cases cover steps, constructors and arms of several steps that lack
[parentheses around them](../../../lyren/syntax/ungrouped.md). Three cases are controls: clauses that lack an arrow, a bar at the
column of no arm and a bar without an arrow.

A fifth run reads [scopes.txt](scopes.txt), whose handlers have their
[body on the lines below](../../../lyren/syntax/README.md#operands) instead of parentheses.
The sources marked `broken` have a handler with no deeper line below it. Each keeps
`(missing body)` behind the handler, and the next line is a step of its own.

A run of its own reads [lone.txt](lone.txt), whose sources have
[one clause without its bar](../../../lyren/.x/spec/05-bars.md#one-clause-without-its-bar).
Each stands beside the same source with the bar and gives its tree. The sources marked
`read` keep the arrow of a type, and those marked `broken` need the bar.

The `b` mode of [drawn.lyr](drawn.lyr) draws 120 programs and writes each twice
from the same draws, once with signs and once with columns, comments and line
breaks at random places. A bar, a pipe and a body start no line further left
than allowed. Both give the same nodes, and the layout settles with its steps at
their levels. A layout that puts what follows a body behind a
comment at the column of that body fails there with `layout changed the tree`,
since the line would be a step of its own.
