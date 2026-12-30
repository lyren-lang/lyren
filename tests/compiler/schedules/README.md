# Workers in every order

A run of a program with [workers](../../../lyren/generate/counts.md#workers) shows one order
of their steps, and mostly the same one again. In 3,000 runs [busy.lyr](busy.lyr) printed
one of its three answers. This suite runs the generated program in every order. It finds a
lost update, a torn read, a handle that comes back from zero or a wait without an end in
any of them, and not only in those that a processor happens to take.

[replay.lyr](replay.lyr) takes the programs of this folder and those of the
[corpus](../program/) that share a mutex, an `rw_lock` or an `arc`. For each of them

- it runs the program 40 times with real threads,
- it searches all orders of the program that the process linker makes,
- it does so once more with a system that may refuse any of the threads, and once more with
  workers that may [trap](#a-worker-that-traps) in front of any step,
- it searches all orders of the program that [Coda](../../../coda/README.md) makes of it,
  which has to take the same number of states.

`NAME.out` has the answers of all orders, each with its exit status, in the order of their
texts. The search has to find exactly these, and a real run one of them. The last search
may also find that a task ended without a result.

| Program | What it shows | States |
| --- | --- | --- |
| [busy](busy.lyr) | Two tasks that do not wait for a mutex. The sum says who found it busy | 961 |
| [pairs](pairs.lyr) | A reader never sees one word of a writer without the other | 13,592 |
| [poisoned](poisoned.lyr) | A task fails while another one waits for the mutex | 713 |
| [crowd](crowd.lyr) | Four tasks wait for one mutex, and no addition is lost | 185,718 |
| [owners](owners.lyr) | An upgrade beside the last release of a handle | 3,739 |
| [closed](closed.lyr) | Three tasks give up the handles of a value, whose destructor runs once | 226 |
| [beside](beside.lyr) | The caller waits for a mutex while a worker comes to its end | 303 |
| [stopped](stopped.lyr) | A task ends the program with the mutex that all others wait for | 3,133 |
| [left](left.lyr) | The same for two tasks that a failure cancels | 375 |

[patient.lyr](patient.lyr) is too long for a search and only runs with real threads. A
worker keeps a mutex for about a second, and the caller waits as long. In the program of the
process linker the worker runs out of fuel first, and [all of it ends](spent.out).

## What runs

Nothing here is a model of the runtime. [hooks.lyr](hooks.lyr) puts calls of
[trial.txt](trial.txt) in the place of the few operations by which a thread can notice
another one: the load and the exchange of a shared word, the start, the end and the join of
a thread, waits and pipes. The packaged runtime and the generated text are the same bytes
otherwise. A list in hooks.lyr says how often each of these stands in the text, so an
access that a change adds to `next_workers` stops the suite.

Between two such calls a thread works in its own copy of the memory. So its state is the
list of answers that it got. [attempts.lyr](attempts.lyr) starts a process with such a list
and gets the next question. [explore.lyr](explore.lyr) keeps the shared words and one list
for each thread as a state, and goes from each state on with each thread. A turn of a
waiting loop that changes nothing leads back to the state before, so the search ends. Each
turn does what a long wait does before it sleeps.

## What each step has to respect

The outcome alone does not show a mistake that this program survives. So
[rules.lyr](rules.lyr) also looks at each step in each state:

- A thread opens only a gate that it holds, takes no second one and waits for nothing behind
  one.
- The state word of a mutex changes only behind its gate and by a row of one table. It is
  always what the threads hold.
- A holder reads the words behind the lock, and only the writer changes them.
- A strong count goes up only from one on, and a weak one only beside a living value.
- Two threads never have a load and an exchange, or two exchanges, of one word next, unless
  that word is a gate. So there is no other race.
- Only the parent counts the tasks of a record, and a worker uses only what is counted.
- Some end follows from every state. So no order leads to a deadlock. The program ends only
  after all of its workers, as a real one does.

The first two and the fourth are the rules of [locks.lyr](../../dependent/theorems/locks.lyr)
and [counts.lyr](../../dependent/theorems/counts.lyr). The kernel accepts proofs there that
these rules are enough for any number of workers, handles and words. The search shows that
the program follows them, for the numbers in these programs.

## A worker that traps

A thread that traps or has no fuel left runs none of the runtime any more. It can hold a
gate, a mutex or the lock of a count at that moment, and nobody opens it again. So with
`trap` behind the program the search lets each worker end in front of any of its steps. All
rules above hold on, and an end has to follow from every state. This shows that the others
[learn of it](../../../lyren/generate/counts.md#a-holder-that-ends) in time. Only crowd
does without this search, since it has more states than fit.

## Broken runtimes

[broken.lyr](broken.lyr) has twenty changes of the runtime with one mistake each, such as
a gate that opens to everyone, words that follow the release or a caller that does not look
for a lost lock. The suite makes each of them in the packaged text, and the search has to
name the rule that it breaks or to find another answer.

## Run it

The group `reuse` of the [workspace tests](../../../lyren/build/tests/workspace.lyr) runs the
suite. It takes about 20 seconds with four processors. To run it alone or to search one
program, build it from the root of the repository.

```sh
tools=$(dirname "$(cat .work/boot-path)")/workspace-tools
work=$(mktemp -d .work/schedules.XXXXXXXX)
bash .x/join.sh --tools "$tools" tests/compiler/memory.lyr \
  lyren/build/native/records.lyr .x/{native_host,build_steps,workspace}.lyr \
  tests/compiler/coda/built.lyr tests/compiler/schedules/{broken,replay}.lyr |
  "$tools/bind" | "$tools/link" > "$work/suite"
chmod 700 "$work/suite"
"$work/suite" "$tools" "$work"
"$work/suite" "$tools" "$work" tests/compiler/schedules/busy.lyr
"$work/explore" "$work/subject" trap
```

The last but one prints the answers of one program and how many states it has. The last one
searches the same program with traps. The program is one without imports, as all in the
corpus. A step that breaks a rule ends the search
with the rule and all steps up to it. A program that the search cannot follow ends with
`Not completed` and the reason, which is no answer about the program.

## What it leaves open

- **One order of the shared words.** The search takes for granted that all threads see the
  loads and exchanges in one order. The machine code has to see to that.
  [litmus.lyr](../files/litmus.lyr) tests it with real threads.
- **The size.** A program has at most five workers at a time, 64 shared words and an output
  of 65,535 octets for each stream. The proofs have no such limit.
- **Time.** The clock stands still. A program whose wait has a limit of time is
  `Not completed`.
- **Lines and long texts.** Workers send lines to each other through
  [rings](../../../lyren/generate/program_lines.lyr) in shared memory, by copies that the
  search does not know. It also has no room for a text of 32 KiB. The
  [corpus](../program/) runs such programs with real threads only.
- **A trap of the caller.** Only workers trap in the search. If the caller does so with a
  lock, a worker that waits for it [does not learn of it](../../../lyren/generate/counts.md#a-holder-that-ends).
- **Fairness.** An end can follow from every state, but a thread may wait for as long as
  others come before it.
- **Other systems.** The programs run on Linux. In a browser the
  [host](../../../lyren/build/web/workers.md) keeps the table of the locks, and nothing
  here runs its code.
