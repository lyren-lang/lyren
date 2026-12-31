# Comparison plan

Test whether a single file helps writers get more correct programs than the
repository does. Use the [writing round](../error/README.md#record-real-mistakes)
with a short fixed budget. Leave the commands of the language unchanged.

- Freeze both four-task packets, the expected lines and the writer instructions
  before writing the guide. The [seen packet](seen/tasks.md) fixes inputs
  and outputs for [writer tasks](../error/prompts/write.md) 2.2, 4.2, 5.3 and
  7.3, in that order. An independent writer sets the [held packet](held/tasks.md)
  and the expected lines. The guide author opens neither until the guide is
  frozen. Use the [recorded mistakes](../error/history.md#programs-from-recorded-sessions-26-december-2026)
  to choose what to teach.
- Each packet gets three fresh writers of the same model and effort. Join
  [the instructions](writer.md), one condition ([none](none.md),
  [guide](guide.md) or [repository](repo.md)) and the task sheet, with
  one blank line between files. Keep the answers out of all six packets.
  Use the same compiler and clean working directories. Show the repository
  group only the revision before this experiment.
- Give each program one check and two executions. This replaces the earlier
  ceiling of 25 calls. A fixed three calls makes the groups comparable,
  including an unchanged last run for a program that already works.
  Count the successful first checks and both executions separately.
- The primary score is the number of held tasks with exit 0 and exact
  stdout on the last execution. Ignore only the final result line beginning
  with `value `. Require the line endings in the answer file. Report a wrong
  output, a rejection, an unsupported program (exit 2), a timeout after 60
  seconds and other failures separately. Preserve the last sources for audit.
  Report each task, including ties and losses. Do not pool the two packets.
- Count tokens in the packet, reference replies and compiler feedback
  separately with `o200k_base`, including repeat reads. These measure text
  supplied by the experiment. Exclude the agent runtime, tool envelopes,
  self-authored code, reasoning and replies. Cap the guide at 8,000 tokens.
- Run each condition once per packet. Changes after scoring need a new
  comparison with fresh held tasks. A small sample can show what happened
  here, without establishing which material will help another writer.
