# Join two tasks

Compute two squares and add them. Keep a separate record of what each task prints and what it returns. Then change the order of the waits and find out which observations can tell the difference.

## Start with the worker {#work}

Open [tasks.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/tasks.lyr) in the full dialect. Cover the top half and read the last declaration first.

```lyren full
let env.core.(
  effect.(fail, log),
  failure.(oom),
  mem.(alloc),
  num.(u32),
  text.(string),
)
let env.std.io.(println)

let work : string -> u32 -> u32 / log, alloc, fail oom :=
  | name n ->
    println "${name} works"
    n * n
```

Write two lines on paper, one for each call. For `work "left" 3` the text is `left works` and the number is 9. For `work "right" 4` they are `right works` and 16. The slash in the signature puts `log` among the effects. The last expression supplies the `u32` result. You can add the numbers without parsing any messages.

## Give both futures to a scope {#scope}

```lyren full
let env.core.task.(future, scope, spawn)

let main :=
  | () -> with scope
    let left  := spawn (future (work "left"  3))
    let right := spawn (future (work "right" 4))
    left.await + right.await
```

Read from the inside out. `future` saves a computation for later. Creating it does not print the message. `spawn` hands the future to the surrounding scope and returns a task. The task may run on the same worker. Mark the two names as handles to results still to be collected.

Follow the last line of the body. Each `.await` retrieves the number from its own task. Add 9 and 16 and carry 25 out of the scope. The scope waits for its tasks to finish even if you leave a result unused.

## Check the order of the messages {#trace}

With a driver from this revision, run `lyr run --interpret lyren/compiler/examples/next/tasks.lyr` at the repository root. Compare the three lines with the [transcript](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt). It shows `left works`, `right works` and `value 25`, then status 0.

In a copy, try `right.await + left.await`. The [reference evaluator](https://github.com/lyren-lang/lyren/blob/main/lyren/interpret/ownership.md) lets the body continue after each spawn. Awaiting an unfinished task runs the pending tasks of this scope in spawn order. Neither worker pauses here. The left message still comes first, even when you ask for the right result first. This trace measures no parallel speedup.

## Exercise — distinguish the two results {#order}

Addition hides a swapped pair. In [scope_value](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/tasks.lyr), find the task holding 9 and the one holding 4. Collect the second result in `least` first. What does `first.await - least` give?

The answer is 5. The second wait retrieves 9 even though you have already collected 4. For a second test, follow `scope_order` in that file. Only the second task has a name you use. The trace is `body`, `a`, `b`, `end`. Discarding the first handle leaves its work scheduled.

## Repair an escaping task {#escape}

Run `lyr check lyren/compiler/examples/next/reject/tasks.lyr`. The [rejected program](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/tasks.lyr) depends on where the block of its scope ends.

```lyren
let env.core.(num.(u32), task.(future, scope, spawn))

let main :=
  | () ->
    let job := with scope
      spawn (future (u32 1))
    job.await
```

The scope would return the task itself. N30 points to `with` on line 7 and the check exits with status 1. Move the binding and `job.await` inside the same scope, following the shape of `main` above. The value crossing the boundary is now the number 1. Waiting immediately after the boundary was already too late.

## Exercise — catch a failed task {#failure}

In [failed_task](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/tests/evaluation/units/tasks.lyr), the first task produces 1, the second propagates `err 9` and the third holds a handle. The body awaits only the first. Predict the result of the outer `attempt` and whether the third task starts.

The evaluator ends the scope on the second task's failure. It drops the waiting third task's capture without starting it. The outer result is `err 9`. The [checker rules](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/rules.md) assign task failures to the scope. Wrapping just the await inside it misses this failure. To deliver a failure as one worker's data, put `with attempt` inside that worker's future.
