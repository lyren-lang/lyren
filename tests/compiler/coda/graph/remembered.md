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
| `passes`, `memory`, `threads`, `vectors`, `level_calls` | The setting: other passes, a larger memory, a thread, a vector in another function, a call that keeps some room |
| `pure_callee`, `telling_callee`, `own_call`, `results`, `room_left`, `order` | What the function sees of the ones that it calls |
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

A module needs some more bytes than its small functions have, since the optimizer leaves
the log alone if there is [little room](../../../../coda/graph/memo.md#what-it-remembers). The
function `fills` in the modules is there for that.
