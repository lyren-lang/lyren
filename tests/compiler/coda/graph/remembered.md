# Results of earlier runs

[Suite 89](remembered.lyr) gives the optimizer a [log](../../../../coda/graph/memo.md) of what it
did before. Its answers have to be those without one. The lines of
[remembered.txt](remembered.txt) are about what belongs to the key of the log:

```text
NAME | MODULE | EDIT | REQUEST | MODULE | EDIT | REQUEST | LIMIT | MISTAKE
```

The first request makes a log, and the second one uses it. `MISTAKE` is an edit of the
optimizer that leaves something out of the key or takes an entry unseen, and then one of the
two answers has to be another one. For some of them the work or the room has to end
between the functions, so `LIMIT` is an edit that makes a limit small enough for that. It
stays the same with and without the log.

`EDIT` is the one of the [other tables](README.md#verifier-cases).

| Part | Where the mistake shows |
| --- | --- |
| `frame_capacity`, `frame_caller`, `frame_exposed` | Change the initial room, a caller's charge or the exports. Replaying [the unchanged leaf](modules/frame_gaps.coda) can then miss an overlapping store. |
| `passes`, `memory`, `threads`, `vectors`, `level_calls`, `safe_loads` | The setting: other passes, a larger memory, a thread, a vector in another function, a call that keeps some room, `core` non-trapping load guarantee |
| `callee_write`, `callee_grant` | Reuse a caller across a change to a store behind a tail call or to the scale of a writable host argument. Lower the replay margin so a small module exercises a hit. |
| `retest_write` | [Changing a callee](modules/retest_calls.coda) makes its store overlap a read exposed by a guard split. Check that the caller reloads it. |
| `pure_callee`, `telling_callee`, `aware_callee`, `own_call`, `results`, `room_left`, `order` | What the function sees of the ones that it calls |
| `features`, `too_large` | A function that may have no entry |
| `some_functions`, `other_passes_between`, `refused_group`, `refusing_function` | A group that stops or is taken back, and code that changes without the log |
| `no_room`, `saving`, `effort` | The numbers of an entry, which say where the request ends |

No line shows what `are_plain` in [memo.lyr](../../../../coda/graph/memo.lyr) is for, which
leaves out a function with a signature among its types. Without it an entry could come from a
function with another type, and that showed only in the work while that grew with the text of the
types. It no longer does.

Then every text of the suites and of the examples goes through all passes, twice and with
one log that grows from module to module. The second time nothing may be new. At last a log
gets another bit at 200 places, ends at 200 places and goes on with what a run has added to
another log. The answer stays the same, and the damaged log gives way to a new one.

The two-run fixture also requires a packed first segment. Giving its first short
word the long spelling leaves the decoded words and sum intact. The reader still
has to discard this log and produce the same module.

A module needs some more bytes than its small functions have, since the optimizer leaves
the log alone if there is [little room](../../../../coda/graph/memo.md#what-it-remembers). The
function `fills` in the modules is there for that.

## Where instructions come from

The optimizer that [lists the origins](../../../../coda/graph/origins.md) of its instructions
answers each of those texts too. Behind the list its answer has to be the one of the usual
optimizer. The lines of [origins.txt](origins.txt) have the list of a small module, with `; `
in place of each line feed:

```text
NAME | MODULE | EDIT | REQUEST | LIST
```

The one that says [why a pass left something as it is](../../../../coda/graph/decisions.md)
has two lists in front of its answer. [decisions.txt](decisions.txt) has the first one for a
[module](modules/decided.coda) with a moved product, reads and a call that must stay, and a
function with too many copies. A tool with room for two lines says `lines 2 of 9`.

## Short records

With the index limited to 512 records, run `all lanes` on
[remembered](modules/remembered.coda) and [wrapped_gaps](modules/wrapped_gaps.coda).
Together they use more than 384 records with ample room for their bytes.
The second request must drop unused records. Otherwise the next module,
[wrapped_gaps_less](modules/wrapped_gaps_less.coda), can fill the index
before the pass results are saved. Ask twice. The answers must match
the run without a log and the last request must give `more 0`.
