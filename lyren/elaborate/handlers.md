# Operations and handlers of a program

What the [checker](README.md) and the [evaluator](../interpret/) support of
[operations of a program](../.x/spec/28-computation.md#operations-of-a-program) and
[handlers by clauses](../.x/spec/28-computation.md#handlers-by-clauses).

```lyren
let env.core.num.(u32)

let ask : () -> u32 / ask

let give : u32 -> (() -> a / (ask, e)) -> a / e :=
  | n -> (
    | (ask () k) -> k n
    | x          -> x
  )

let main : () -> u32 :=
  | () -> with give 21
    ask () + ask ()
```

`main` is 42. The [requests](../.x/tests/effects/handlers/requests.lyr) run more
programs, and the [promises](../.x/tests/effects/handlers/promises.lyr) show what a
unit gets wrong.

| Form | Checker and evaluator | Generator |
| --- | --- | --- |
| `with h (body)` for a function `h` | Yes | Yes |
| An operation that comes back, `ask : () -> u32 / ask` | Yes | Yes |
| A clause that ends with `k`, with inputs of the handler as its state | Yes | Yes |
| A clause that works on after `k`, as `k n + 1` | Yes | Yes |
| An operation that never comes back, `stop : u32 -> a / stop` | Yes | Yes |
| An [operation of the host](host.md), `(give_text _ _ k)`, but `give_turn` and `pass_time` | Yes | Yes |
| A clause that stores `k` or hands it on | No | No |
| An [entry with parameters](#entries-with-parameters), `get s` | Yes | Yes |
| An operation with `async` | No | No |
| `let _ := with h;` for any other handler | Yes | Yes |
| `let _ := with defer e;`, see [delayed cleanup](results.md#delayed-cleanup) | Yes | Yes |

*No* means a verdict `unsupported` at the place. Some more limits hold:

- The inputs and the answer of an operation are plain data: numbers, truth values,
  texts, bytes, and products, options, results, records and sums of them. No loan, no
  function, no box, no sum that holds itself and no type parameter crosses to a handler
  yet, except for a parameter of the entry. The vec of `pour_input`, `pour_file`,
  `pour_open` and `pour_random` does cross, on loan: a clause may add bytes to it before `k`.
- A `str` or `bytes` is a loan that no table shows once it is an input. An operation
  that never comes back takes one that nobody owns, as a literal. Its handler gets it
  after the function or clause value of the request has ended, so lending a local of
  that is rejected `region`, see `lost_request` in [requests.lyr](requests.lyr). It may
  lend a place from around the computation of `with h (body)` where the request stands
  right in `body`, outside of a clause value or a future, and `h` is a function of the
  unit, maybe given its first inputs as in `caught 10`, that takes the computation next
  and answers the operation. No given input keeps a loan, and the answer shows no
  function. `h` may also be a local whose plain binding gives it such a value, as in
  `let h := caught 10;`, if each clause of the function has an input left after the
  given ones: then the local holds the arguments and nothing that a call made, so it
  can outlast the scope. So may a local whose binding names such a local, and a `match`
  whose arms each give such a value. A name there means what it meant where it was
  checked, so a later local of the same name changes nothing, and a name that a pattern
  of the arm binds is no function. A local may also hold clauses, as `let caught := |
  (stop cause _) -> ... | x -> x;`, also with locals of their own, if nothing that they
  capture could keep what a request lends or the computation: a copy of a number or a
  view of a text may stay in them, but no place that takes a loan, as a cell, and no
  function. The local may keep only shared loans of places that take none, as of the
  text of a captured view. Then the type of the use stands for the declared one, see
  `lasting_clauses` and `clauses_run_within` in [handler_heads.lyr](handler_heads.lyr).
  The scope may give such a local its first inputs, as in `with (caught 10)`, if each
  clause has an input left after them and none of them keeps a loan, see
  `clauses_given`. An arm of the `match` may name such a local too. The check judges
  the local that the name meant in the arm, also where a later local of the same name
  hides it at the scope. The answer then holds the loan in any part, as
  [EFF.HANDLE.192–194, 198–200 and 272–277](../.x/tests/effects/handlers/lent.lyr),
  [282–291](../.x/tests/effects/handlers/locals.lyr) and
  [292–296](../.x/tests/effects/handlers/local_clauses.lyr) show. Any other loan there,
  as under a handler that is an input, or such an operation as a value, is unsupported.
- In the body of a function of the unit, outside of a clause value and a future, such a
  request may also lend what came in with an input, as `missing key` does in
  `lookup : str -> u32 / missing`: the caller holds that place. The checker notes which
  inputs the requests of a function lend, also through the functions that it calls. A
  call lends what goes into these inputs as a request at the call would, so a call that
  lends one of them a text of the computation is rejected `region`, and one right in the
  computation of a handler that answers each such operation of the row passes. An input
  that no request takes may hold any text. A function that lends an input is no value:
  `apply lookup t` is unsupported.
- That holds for a function that calls itself, too, and for a group of functions. While
  the check of a callee has not ended, what a call would lend waits until a request of
  the group takes that input, see `if_lent` in [lent_requests.lyr](lent_requests.lyr) and
  [EFF.HANDLE.278–281 and 853–858](../.x/tests/effects/handlers/callers.lyr). If a
  request takes a local that holds a loan, as `same` after `let same := key;`, nothing
  tells whose loan that is. It counts as one of every input, and a call that lends a
  local to such a function is unsupported. So is a group where more than 256 different
  calls wait.
- A call without its last inputs, as `lookup key` for `lookup : str -> u32 -> u32 / missing`,
  requests nothing yet. The function that it gives holds the loan and may leave in a tuple
  or an answer, whose type shows no request. So it is unsupported if it lends what came
  in or a place from around, as in
  [lost_request_partly_given](../../tests/soundness/effects/lost_request_partly_given.lyr).
  `lookup "kept"` passes, and so does `(stop text) 1` right in the computation of a
  handler that answers it, since the last input comes at once.
- What a request that comes back lends may have ended after `k`, so to name it there is
  rejected `region`. The work after `k` names nothing else of its clause whose type has
  room for a loan. See [settled.lyr](settled.lyr).
- A clause can return the loan from a request directly, even when the request
  input shadows an outer loan. If it returns a captured `str` or `bytes` input
  directly and the computation returns a type parameter, the checker rejects
  `region` at the answer. Other possible captures in borrowed answers are
  unsupported. See the [loan cases](../.x/tests/effects/handlers/lent.lyr).
- The inputs that a handler keeps hold no loan and no function. One may have the type of
  a parameter, as `s` in `keep : s -> (() -> a / (get s, put s, e)) -> (a, s) / e`. Then
  each use of `keep` puts a type there that holds none, or it is unsupported `region` at
  its place. [loanless.lyr](loanless.lyr) notes that as the checker notes
  [copies](declarations.md#copies-of-a-type-parameter), which `k s s` asks for, too.
- A value that must be consumed is no input of a handler by clauses.
- When a clause for a plain operation ends in a `match`, each path through
  its arms must call the rest exactly once. Two calls in one arm would take
  the same suspended values twice. The checker reports the second use there, as in
  [EFF.HANDLE.195–196](../.x/tests/effects/handlers/after.lyr).
  A call before the match or in its subject counts in every arm. As with
  [other moves](rules.md), a call in even one arm prevents a later call
  after the match. The checker points to that later call, as in
  [EFF.HANDLE.205–209](../.x/tests/effects/handlers/promises.lyr).
  In a [pipeline](images.md), the input runs before the stage. If an arm
  in the input resumes, a second call in the stage is the one at fault.
  The right operand of `∧` or `∨` counts as one such arm. It may run,
  so it may not resume twice or take the rest from a later call. It may
  also be skipped, so a call there alone cannot promise an answer. See
  [EFF.HANDLE.210–212](../.x/tests/effects/handlers/promises.lyr).
- The rest is a name like any other. A pattern inside the clause that binds it hides it
  there, so a call of that name is no call of the rest, as in
  [inner_names.lyr](../../tests/next/handlers/inner_names.lyr).
- A [guard](../.x/spec/06-guards.md) must leave the rest for the next clause
  or arm if it fails. The checker rejects a use of the rest in the guard
  even if a pure function outside the handler has the same name. A pattern
  inside the guard can still bind that name. See
  [EFF.HANDLE.201–203](../.x/tests/effects/handlers/promises.lyr).
- A rest that shares its name with a constructor of the unit is unsupported where a
  pattern in the clause writes the name alone and the declaration around the clause has a
  `let` or a typed input of that name, since the pattern may bind it then.
- Whether `ok x` in a clause is two inputs or one pattern, the written type tells, see
  [outcome_inputs.lyr](../../tests/next/handlers/outcome_inputs.lyr). A function that a
  call passes without one is read as a pattern. Where neither gives a reading, a rest
  named `ok`, `err` or `box` is unsupported where it is the first of several atoms.
- What a clause requests is known. A callback that may do anything, as one with the row
  `e2`, could fail there.
- Before `k` in the expression that goes on after it stand only names, their members and
  numbers, so `n + k n` works and `f n + k n` does not. Write `let m := f n;` first.
  Nor does work follow a `k` below another handler, in a function or in an arm of a
  `match` whose value goes on.
- The work after `k` cannot fail and lends no local of its clause. In native code it
  holds no owner that a provider serves, and the handler gives plain data.
- A handler by clauses has a signature, which says what the last column is. A
  [local function](declarations.md#local-functions) with one may read what is around it.
- In native code the inputs that a handler keeps are plain data or
  [own something](../generate/owners.md), alone or in a tuple or a record. `keep a b`
  without its computation is a function value, which holds them until the computation
  comes. A generic handler has all of its arguments where it is written, as in
  `with (give 21) (e)`, but not in `let h := give 21;`.
- With an operation that never comes back, the inputs and what the computation gives are
  plain data in native code. They take at most 14 words with the request. Such
  an operation has all inputs where it is used, so it is no function value. A generic
  handler needs a computation that can come to an end: in
  `with caught (put 1; stop 9)` nothing tells the generator what `a` is.
- The evaluator nests 120 evaluations, see its
  [limits](../interpret/README.md#limits-and-cost), and a handler by clauses takes six of
  them, or eight with work after `k`. So 19 functions that each put a handler around the
  next one stand around a request, and below one handler a function that adds up what it
  requests calls itself 37 times instead of 39. A deeper run ends with `limit 7`.
  Requests one after another take no room.

## How it works

The parse filter leaves words that no source can spell, so every filter behind it knows
two primitives and no handler:

```text
let ask : () -> u32 / ask :=
  | () -> REQUEST ()

let stop : u32 -> a / stop :=
  | cause -> LOST cause

let keep : u32 -> (() -> a / (get, put, e)) -> (a, u32) / e :=
  | s c -> match ANSWERS (c ()) s (| s () -> (s, s)) (| _ t -> (t, ())) with
    | (s, x) -> (x, s)

let caught : (() -> a / (stop, e)) -> result a u32 / e :=
  | c -> match ANSWERS (c ()) with
    | err cause -> err cause
    | ok x      -> ok x
```

Work after `k` becomes a function of the value that the rest gives. `LATER` sets it aside
and gives the answer, and `SETTLED` takes the value of the handler through all of them,
the newest first:

```text
let give : (() -> u32 / (ask, e)) -> u32 / e :=
  | c -> SETTLED (match ANSWERS (c ()) (| n -> LATER n (| r -> r + 1)) with | x -> x)
```

With an operation that never comes back, `ANSWERS` gives a result: `err` of what the
handler held and what was requested, or `ok` of what it gives without one. With several
such operations the error is a result again, whose `ok` stands for the first of them.

An operation of the host asks the host at once, as `TAKE_TIME ()` does, see
[host.md](host.md#how-it-works). If a clause of the program names it, each declaration
of it becomes a request with the word below, and the host answers where no handler
does:

```text
let take_time : () -> (u32, u32) / clock :=
  | () -> REQUEST[TAKE_TIME] ()
```

`left_open` of [requests.lyr](requests.lyr) takes `clock` out of a row only if the
handler has a clause for each operation whose type names `clock`.

| Part | Where |
| --- | --- |
| `REQUEST` or `LOST` in a declaration without a value, or a mark for one whose row does not name it | [operations.lyr](operations.lyr) |
| `let _ := with h; rest` as `with h (rest)`, and `with h (body)` as `h (\| () -> body)`, but for `attempt`, `unsafe`, `scope` and `alloc p` | [bodies.lyr](bodies.lyr) |
| `ANSWERS` and one function for each operation | [handlers.lyr](handlers.lyr) |
| `k s v` as the end of a function becomes `(s, v)`. A `k` that is lost, stored or used twice leaves a mark | [rests.lyr](rests.lyr) |
| `LATER` and `SETTLED` for the work after `k` | [afters.lyr](afters.lyr) |
| A request in an arm of `match` or in an earlier column | [misplaced.lyr](misplaced.lyr) |
| The entry of an operation in a row, and the letters beside it | [requests.lyr](requests.lyr) |
| Calls of a function whose requests that never come back lend what its inputs bring | [lent_requests.lyr](lent_requests.lyr) |
| The types and the row of `ANSWERS` and of `with h (body)` | [scoped.lyr](scoped.lyr) |
| What a local or a `match` at the head of `with h (body)` stands for | [handler_heads.lyr](handler_heads.lyr) |
| Those of `LATER` and `SETTLED` | [settled.lyr](settled.lyr) |
| `\| n -> (\| c -> e)` as `\| n c -> e` for a handler that a clause gives | `join_answers` in [handlers.lyr](handlers.lyr) |
| The words at run time | [requests.lyr](../interpret/requests.lyr) and [settled.lyr](../interpret/settled.lyr) of the evaluator, [requests.lyr](../generate/requests.lyr), [leaving.lyr](../generate/leaving.lyr) and [settled.lyr](../generate/settled.lyr) of the generator |

An entry of a row is the number of the declaration, see `first_operation` in
[masks.lyr](masks.lyr). `ANSWERS` checks `c ()` as a computation of its own, takes the
answered entries out of its row and adds what the functions request. An entry that is
left in the row of `main` is an error there.

**Leaving.** A request that never comes back leaves the way of a failure, so
[duties.lyr](duties.lyr) lets no value wait there that must be consumed. No `attempt`
catches it, see `gather_effect_word` in [effects.lyr](effects.lyr). The evaluator raises a
value of its own kind, `value_left`, which names the handler that takes it.

**Letters.** For `give`, the row `(ask, e)` of an input says that `e` holds no `ask`.
`requests.lyr` keeps such pairs when it reads a signature. Whenever a call finds the
effects that a letter stands for, none of them may be such an entry, and neither may a
letter that could hide one, as in
[EFF.HANDLE.030](../.x/tests/effects/handlers/promises.lyr). The same holds for each row
within an input, so a function that takes a handler and a computation cannot hide from
its caller that the one answers the other, as in
[handler_input_hides_request](../../tests/soundness/effects/handler_input_hides_request.lyr).
The row `(fail u8, e)` keeps `fail u8` out of `e` in the same way, for
[`attempt u8`](results.md#one-failure-of-several).

## Entries with parameters

A row names `get u32` by a record of the types: the operation and its parameters, see
`type_entry` in [types.lyr](types.lyr) and `new_entry` in [masks.lyr](masks.lyr). A use
of `get` has an unknown there, as for any type parameter, and `meet_around` of
[entries.lyr](entries.lyr) gives it the parameter from the row around the call as soon
as the call adds its effects. Where two rows meet, `meet_entries` does the same.
The function that answers a request has no row of its own, and what it requests goes
to the computation around the handler. So `clause_entries` keeps the row of the
handler for it, and `get ()` in a clause takes the `u32` of `/ (get u32, put u32, e)`,
as in [EFF.HANDLE.853](../.x/tests/effects/handlers/requests.lyr).

The evaluator finds the handler of a request by the operation alone. So `get u32` and
`get string` never stand in one row that somebody answers, and no letter hides one of
them beside the other. Both are `unsupported`. They may stand in rows that are apart, as
in [EFF.HANDLE.127](../.x/tests/effects/handlers/entries.lyr).

What a parameter becomes has to cross to a handler. So the parameter `s` of a signature
that writes `get s` gets a note, and each use hands it to what stands for `s`, as with
[copies](declarations.md#copies-of-a-type-parameter). A generic function may answer the
entry itself then, although its type does not show it:

```lyren
let both : t -> (t, t) :=
  | v ->
    let (r, _) := with keep v
      (get (), get ())
    r
```

`both` takes a number or a text of its own. A box is unsupported `effects` where somebody
gives it to `both`, see [sent.lyr](sent.lyr). If the operation never comes back, the type
holds no loan either. No use sees the note of a parameter that belongs to a local
function, so an entry with one is unsupported. `check_parameters` looks at each record
once more at the end of the unit, when all types are known.

A native program has a function for each type that an operation is used at, as for any
generic function. The `()` of `get ()` does not tell the type, so the checker does: `E`
of the [settling filter](README.md) hands over what each use gave the parameters that an
entry names, and [told.lyr](../generate/told.lyr) makes the instances from it. A clause
of a handler has no written type for the inputs of such an operation, see `type_open` in
[arena.lyr](../syntax/arena.lyr). Its handler tells the generator what they are. A use of
any other function hands over the parameters that none of its inputs names, as the `a`
of `empty : () -> tree a`, see `ask_untold` in [indices.lyr](indices.lyr). A call with
a `none` argument hands over what that option may hold, see `ask_empty_inputs` there.

## In native code

The functions behind `ANSWERS` are known where the handler is written, but which handler
answers a request is not known before the program runs. S0 calls a function by its name.
So the handler opens a link, a block of the machine that names the one around it, and
each operation gets a function that looks for the innermost link which answers it:

```text
let lr_ask := | (m : bytes) : (u32, u32, u32) -> (request_0 m (word_at m 36) (word_at m 36))

let request_0 :=
  | (m : bytes) (top link : u32) : (u32, u32, u32) -> match link_call m link with
    | 1 -> (
      let _ := set_word m 36 (block_word m link 0);
      let (status, value, second) := lr3_give m (block_word m link 3);
      let _ := set_word m 36 top;
      (status, value, second)
    )
    | _ -> request_0 m top (block_word m link 0)
```

Word 36 names the innermost link. Here 1 is the number of the only handler, and the
link holds the `n` of `give` as its first own word. The inputs of a handler stand in the
link, too, and what a clause gives for the rest replaces them. A clause takes memory from
the provider around its handler, which the link names. So a request costs a walk over
the links between it and its handler and two calls, and it allocates nothing.
The handler gives its block back at the end, also after a failure.

The link owns what the inputs own. A clause cannot fail before it gives the next ones, so
no exit finds a link without them. If the computation leaves the handler, a helper such
as `close_u4` closes the link and drops its owners. At the end the inputs move out of it.

The function of a request to the host has one more arm, for `0` in the place of the
link: no handler is left, so it calls `host_time`. A program whose `main` may not ask
the host has no such arm, since a handler answers there in any case.

A request that never comes back leaves as a failure does, with the status 1:

```text
let request_0 :=
  | (m : bytes) (top link v1 : u32) : (u32, u32, u32) -> match link_call m link with
    | 1 -> request_left m link (0 + keep m 0 v1)
    | _ -> request_0 m top (block_word m link 0) v1
```

So each step on the way drops what the computation holds, the newest first, and closes
the links and arenas inside. `request_left` keeps the operation's inputs and
names the link of the handler. Behind the computation of a handler, `left_past`
compares that link with its own and goes on to leave if it is another one.
Only then does it take the handler's inputs from the matching link. A
[close on the way out](../.x/tests/effects/host/cleanup.lyr) may have changed them,
as in EFF.HOST.078.
An `attempt` passes requests on with `left_on` only where the generator
knows that a request may come by. It keeps these operations in the set of
[what a function may fail with](../generate/raised.lyr).

`SETTLED` opens a link that answers nothing, around that of the handler. So a clause runs
with word 36 at this link, and `LATER` puts a block on its list: the function by its
number and the words that it holds. Each type of a handler with such work has a function
`settle_N` that takes a value through a list, a block after the other. If the rest
leaves, the list is dropped with its link. Such a request costs one block more until the
handler ends, so a handler that only counts does better with an input as its state.
