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

`EDIT` is the one of the [other tables](README.md#verifier-cases). The parts `types_of_*`
begin with `json`, also where nothing changes. Only in Wire v1 does the work for a function
grow with the text of its types, and the mistake shows in that work alone.

| Part | Where the mistake shows |
| --- | --- |
| `passes`, `memory`, `threads`, `level_calls` | The setting: other passes, a larger memory, a thread, a call that keeps some room |
| `pure_callee`, `telling_callee`, `own_call`, `results`, `room_left`, `order` | What the function sees of the ones that it calls |
| `features`, `types_of_blocks`, `types_of_results`, `too_large` | A function that may have no entry |
| `some_functions`, `other_passes_between`, `refused_group`, `refusing_function` | A group that stops or is taken back, and code that changes without the log |
| `no_room`, `saving`, `effort` | The numbers of an entry, which say where the request ends |

Then every text of the suites and of the examples goes through all passes, twice and with
one log that grows from module to module. The second time nothing may be new. At last a log
gets another bit at 200 places, ends at 200 places and goes on with what a run has added to
another log. The answer stays the same, and the damaged log gives way to a new one.

A module needs some more bytes than its small functions have, since the optimizer leaves
the log alone if there is [little room](../../../../coda/graph/memo.md#what-it-remembers). The
function `fills` in the modules is there for that.
