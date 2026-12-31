# A short guide for writing Lyren

The [primer](primer.md) fit in 3,728 tokens. On the four tasks held back
from its author, the writer with the primer solved **three**, the writer
with the repository solved **four** and the writer with no reference solved
**none**. The primer lost one task and tied on three. The condition for
adding `lyr guide` in [#8197](https://github.com/lyren-lang/lyren/issues/8197)
was a win on these tasks. The primer stays an experiment.

## What the writers saw

On 31 December 2026 six fresh GPT-6 Codex contexts used the same default
effort and full-dialect compiler at `52e9086f9b` on macOS arm64. Each writer
got [common instructions](writer.md), one reference condition and four
tasks in order. Each task got one check and two executions, including a
repeat for an early success. The [plan](plan.md), both task sheets and
their eight `.out` files were fixed before writing the primer. A separate
author prepared the held packet. The primer was frozen before its author
opened that packet.

The [recorded sessions](../error/history.md#programs-from-recorded-sessions-26-december-2026)
had 78 failed compiler calls out of 140. Of those, 25 first reported an
unsupported construct, 14 a missing termination argument, eight a grouping
mistake, seven a string type mismatch and seven an undeclared effect.
These informed the examples and the repair advice. The
[seen packet](seen/tasks.md) adapts four of the earlier
[writer tasks](../error/prompts/write.md). The [held packet](held/tasks.md)
tests different programs with the same budget.

## What ran

A correct run exited 0 and printed the expected lines byte for byte, allowing
the runner's final `value` line. The last execution decides each task.
Each cell below gives the exit codes of the check and both executions in
order. Every execution with exit 0 printed the right answer.

| Packet | Task | [No reference](none.md) | [Primer](guide.md) | [Repository](repo.md) |
| --- | --- | --- | --- | --- |
| Held | a. Shuttle wait | 1 1 1 | 0 0 0 | 0 0 0 |
| Held | b. Place initials | 1 1 1 | 2 1 2 | 0 0 0 |
| Held | c. Meeting room | 1 1 1 | 0 0 0 | 0 0 0 |
| Held | d. Brackets | 1 1 1 | 1 0 0 | 1 0 0 |
| Seen | a. FizzBuzz | 1 1 2 | 0 0 0 | 1 0 0 |
| Seen | b. Settings | 1 1 1 | 0 0 0 | 0 0 0 |
| Seen | c. Insertion sort | 1 1 1 | 0 0 0 | 1 1 1 |
| Seen | d. Managers | 1 1 1 | 0 0 0 | 0 0 0 |

Each row below covers 12 calls. The first three counts are successes out
of four. The last two count all calls that ended in a rejection (exit 1)
or `Not checked yet` (exit 2). There were no wrong outputs, timeouts or
other failures.

| Packet | Reference | Check | First run | Last run | Exit 1 | Exit 2 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Held | None | 0 | 0 | 0 | 12 | 0 |
| Held | Primer | 2 | 3 | 3 | 2 | 2 |
| Held | Repository | 3 | 4 | 4 | 1 | 0 |
| Seen | None | 0 | 0 | 0 | 11 | 1 |
| Seen | Primer | 4 | 4 | 4 | 0 | 0 |
| Seen | Repository | 2 | 3 | 3 | 4 | 0 |

- On held b the primer writer first tried `word[0..1]`, then passed the
  arguments to `str.slice` in the wrong order. The final attempt put a
  `result str u32` directly in a string. The checker reported exit 2.
  The repository writer read the UTF-8 module and used `utf8.cut` to
  take one character. A worked example of that operation is worth testing
  with new held tasks.
- On held d both writers with a reference repaired the first check and
  tied. The primer writer used recursive scans. The repository writer
  kept a stack of closing characters.
- On the seen tasks the primer won insertion sort and tied on the other
  three. The repository writer's last update inside a match lacked a
  bounds proof the checker could use. The primer writer used a fixed
  array and guarded both indices.
- Against no reference the primer won three held tasks and tied on b.
  It won all four seen tasks. Even the no-reference writer had the shared
  hint about `log` and feedback from each compiler call.

## Tokens read

Count the packet once and each reference reply and compiler stream separately
with `o200k_base`. Totals include repeat reads and the final execution.
They exclude tool envelopes, agent instructions outside the packet, the
writer's own code, reasoning and responses.

| Packet | Reference | Packet text | Reference replies | Compiler | Total |
| --- | --- | ---: | ---: | ---: | ---: |
| Held | None | 699 | 0 | 1,220 | 1,919 |
| Held | Primer | 709 | 3,728 | 257 | 4,694 |
| Held | Repository | 835 | 18,497 | 299 | 19,631 |
| Seen | None | 550 | 0 | 1,046 | 1,596 |
| Seen | Primer | 560 | 3,728 | 116 | 4,404 |
| Seen | Repository | 686 | 23,235 | 380 | 24,301 |

## Limits and replay

There was one writer per condition per packet. Each could learn from the
earlier tasks in that packet. The repository writers chose their own queries
with capped replies. A different search, another model or a larger repair
budget could change the result. Exact output tests only the listed inputs.
These tasks are now public. Reserve fresh tasks before testing a revision.

[Repeat the procedure](run.md) to check all nine examples, replay the
[72 calls and their sources](calls.jsonl), inspect the
[reference reads](reads.tsv) or collect new sessions.
