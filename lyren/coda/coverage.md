# What the direct compiler covers of the language

[Direct compiler](README.md) · [Storage, failures and instances](programs.md) ·
[Futures, handlers and workers](suspension.md) · [Machine addresses, C and targets](hosts.md)

Do these designs meet the whole specification? No. Each chapter that asks for something at
run time has a row in section 1, but some programs that the language permits are still
refused. Section 2 lists all of these that are known: what the language or Coda has to give
first, and what these designs leave out themselves. And a design is no proof that it works.

| Mark | Means |
| --- | --- |
| Now | [Lowered today](README.md#supported-fragment), at least in part |
| Design | Described here or in the other texts. Not built |
| Open | A question to the language or to Coda has to be answered first |

## 1. By chapter

| Chapter | Subject | State |
| --- | --- | --- |
| 02, 04, 06, 07, 16 | Products, clauses, patterns, sums, order of evaluation, calls of `default` | Now. A clause of a constructor can fail |
| [08](../.x/spec/08-recursion.md) | Recursion, delayed fields | Now for recursion. A delayed field is a function without an input. Productivity is the checker's work |
| [27](../.x/spec/27-transport.md) | Transport of owned values | Design: a map that computes is a call. No such program reaches Coda yet, since the [checker of programs](../elaborate/propositions.md#not-supported-yet) takes neither `transport`, `ua` and `glue` nor `cast h t` |
| [09](../.x/spec/09-types.md) | `comptime`, constants | Now for staged numerals and constants that a program [fills once](#constants). Design for the others there, as in a library |
| [10](../.x/spec/10-elaboration.md) | Instances, erasure, use at other types | Now for [reachable instances](programs.md#6-instances) and for a function that [works at many types](links.md#functions-that-work-at-many-types) where a call names it. Design for [type descriptions](programs.md#types-without-an-instance-of-their-own) |
| | A size that is known only at run time | Now for an array in a pair with its size: [a place for the longest one](programs.md#places-of-a-size-that-is-an-input). Design for an array of a computed length, which the checker has no form for yet |
| [11](../.x/spec/11-levels.md), [13](../.x/spec/13-solver.md), [41](../.x/spec/41-semantics.md), [42](../.x/spec/42-inference.md) | Levels, solver, judgments, inference | Nothing at run time. What they leave are types, evidence and checks that are gone |
| [12](../.x/spec/12-kernel.md) | Paths and transport | Now for proofs, which leave [no words](#erasure-and-evidence). Transport is the row of chapter 27 |
| [20](../.x/spec/20-std-crosswalk.md), [46](../.x/spec/46-library-laws.md) | The library | Library code. It asks for no form of its own. Its laws are tests |
| [40](../.x/spec/40-reflection.md) | Reflection, generated terms | Nothing at run time. They are expanded before, and a rest of `comptime` is an error of the checker |
| [14](../.x/spec/14-data.md) | Texts | Now in part, then [below](#texts). The checker asks for `alloc, fail oom` at a text with holes, and a program can [catch](providers.md#a-request) that `oom` ([#3566](https://github.com/lyren-lang/lyren/issues/3566)) |
| [15](../.x/spec/15-numeric.md) | Integers up to 64 bits | Now |
| | Refined numbers and tuples | Now in a program as the [value below](bare_types.lyr). A library refuses them with `unsupported type`, since a host could give a value that breaks the condition |
| | Floats, wide integers, `nat` and `int` | Now for the four formats of chapter 15, also as `fast` ones, `fma`, integers up to 65,535 bits, and `nat` and `int` in a program: [below](#numbers) |
| | `rational`, `decimal`, rounding | Now for `rational` in a program and for [conversions of floats](float_casts.lyr) in the directions of `T.trunc`, `floor`, `ceil` and `nearest`. Open for [`decimal`](https://github.com/lyren-lang/lyren/issues/9354) and [other rounding modes](https://github.com/lyren-lang/lyren/issues/9353) |
| [17](../.x/spec/17-library.md), [18](../.x/spec/18-interfaces.md) | Evidence, `dyn` | Now for implicit dictionaries, passed as records of functions, with [direct calls](#erasure-and-evidence) where a call gives a constant. Open for `dyn`, which has no form for making or calling one: [#9318](https://github.com/lyren-lang/lyren/issues/9318) |
| [19](../.x/spec/19-services.md) | Operations of the host | Now in a program for [output, input and files](host.md), and for [times](suspension.md#waits-for-a-time). On Linux also [connections](suspension.md#waits-for-a-connection), [names of hosts](host.md#the-addresses-of-a-name) and [programs](suspension.md#waits-for-a-program). Design for these three on macOS: [below](#operations-of-the-host) |
| [21](../.x/spec/21-resources.md) | Ownership, cells, `defer`, counted owners | Now for frame storage, owners, [counted owners](programs.md#counted-owners) in one thread and [`with defer`](../elaborate/cleanups.lyr), whose work may log, give turns and fail in a task. [Child attempts](suspension.md#states-on-one-worker) handle `bool` and `u32` cleanup failures during cancellation. [`mutex` and `rw_lock`](suspension.md#locks) and [typed channels](channels.md) also between threads |
| | `linear` | Now in a program, where a value is what it holds. The checker has seen to its end |
| | `lazy` | Now as a [function](programs.md#6-instances) without an input that runs at most once. An unforced one [drops](programs.md#functions-that-own) what it took |
| | `mem.uninit` | Now for a `mut` local, its fields and its drops, not for a cell. See [empty_places.lyr](empty_places.lyr) |
| | Bit fields | Now for reads. The checker takes no write of one |
| | `ref_cell` | Open: [#9316](https://github.com/lyren-lang/lyren/issues/9316) has to name its operations. Then the [design below](#places-without-a-value-bit-fields-and-ref_cell) |
| | Pinned places, `mem.reserve` | Open: [#9317](https://github.com/lyren-lang/lyren/issues/9317) has to say how a layout is written and a block is used. Then the design of [raw blocks](programs.md#operations-on-raw-blocks) |
| [22](../.x/spec/22-memory.md) | Atomic access | Now for [atomic operations](../../coda/graph/atomics.md). A cell lies where a `cell` does |
| [23](../.x/spec/23-provenance.md) | Pointers into the own memory | Design: an address with the bounds of its origin, compared as the chapter says |
| | Pointers of C | Design: [by copies](hosts.md#3-pointers-of-the-program-and-of-c), so not without a copy |
| | Devices | Open: [#3537](https://github.com/lyren-lang/lyren/issues/3537), then [one form each](hosts.md#devices) |
| [24](../.x/spec/24-layout.md) | Sizes, niches, explicit layouts | Now for [layout](programs.md#layout). Design for [observable native addresses](hosts.md#2-addresses-in-memory) |
| [25](../.x/spec/25-placement.md) | Providers, construction in place | Now for [provider scopes](providers.md), boxes and vecs. Design for [other providers](programs.md#other-providers), which the checker cannot state yet: an arena is its only one |
| [26](../.x/spec/26-destruction.md) | Destructors, partial moves, every exit | Now for drops, also of [cycles](programs.md#drops-without-recursion), and failure unwind, and for the [destructor](programs.md#destructors) of a type that `new` makes, inside of any owner and [in the cycle of a type](programs.md#drops-without-recursion). The destructor of an owner with a name may have other effects than `log` and `alloc`. The checker does not take them yet where the owner has none |
| [28](../.x/spec/28-computation.md) | Functions, packages, handlers, futures | Now for closures, also ones [that own](programs.md#functions-that-own) what they capture, `attempt`, provider scopes, [handlers](links.md), and futures [without a state](suspension.md#futures-without-a-state) and [with one](suspension.md#states-on-one-worker). A future with a name on the stack of who waits only lends what its body does not use up. A call can also [make a child](suspension.md#states-on-one-worker). Open for packages, which have no form in the source: [#9428](https://github.com/lyren-lang/lyren/issues/9428) |
| [29](../.x/spec/29-concurrency.md) | Scopes on one worker | Now for [`join` and `race`](suspension.md#states-on-one-worker), `give_turn`, [scopes](suspension.md#tasks-of-a-scope) and [times](suspension.md#waits-for-a-time) on Linux and macOS, [connections](suspension.md#waits-for-a-connection) and [programs](suspension.md#waits-for-a-program) on Linux, and [replays](suspension.md#replays). Repetition and history are [programs](../../tests/compiler/coda/next/time_programs.txt) |
| | Workers | Now for tasks that compute, stop and wait for a time or a lock, in [programs](suspension.md#6-workers) for Linux x86-64. [Other tasks](suspension.md#what-still-stays-with-the-parent) and targets have one worker |
| [30](../.x/spec/30-execution.md) | Failures, `main` | Now for [printable failures and exit status](README.md). Design for [`stack_full`](recursion.md#what-is-left), which no checker infers yet, and for `net` beyond [local lines](lines.md) on macOS |
| [31](../.x/spec/31-cost.md) | Bounds that a source states | Open: [#9355](https://github.com/lyren-lang/lyren/issues/9355) has to say how. Then the design [below](#bounds). The bound of the stack only on Linux |
| [35](../.x/spec/35-abi.md), [36](../.x/spec/36-freestanding.md) | C, WebAssembly, processor features, boards | Now for [World mode](README.md#world-mode) and [AVX2 detection](hosts.md#features-of-the-processor). Open for callbacks, interrupts and more features |
| [43](../.x/spec/43-operations.md) | Vecs | Now for [buffer requests](programs.md#4-requests), the [tail guard](vec_tails.lyr) of `spare`, which drops what it wrote unless `finish` comes, and `fixed`, whose slots lie in a frame and move along when the vec leaves that frame. A guard runs the destructors of its items too |
| | Elements of size 0 | Now: a buffer of zero bytes with its capacity at the largest index |
| | Iterators | Now for the [stages](programs.md#functions-that-a-call-makes) of `env.std.iter.pull` in a program, also of those [that fail](programs.md#values-that-can-fail). The calls between stages are [direct](#iterators), apart from a test of one word where two functions share a type |
| | Lanes | Now for [groups of 128 bits](hosts.md#lanes) and scalar accesses at the end of a short buffer |
| [45](../.x/spec/45-inspection.md) | From code back to the source, reports | Now for the range of each instruction [in the module](origins.md) before the passes. The rest is a design, [below](#from-code-back-to-the-source) |
| | Measurement | A tool over the finished program. It needs the build identity from the same list and nothing from the lowering |

## 2. What has to come from elsewhere

Until then a unit that needs one is refused with its name, or, where a row says
so, a tool still accepts what the language refuses. A row whose issue is decided
waits for code, not for an answer.

| Subject | What is missing | Who decides |
| --- | --- | --- |
| Two workers | [Thread support](../../coda/graph/threads.md) varies by target. The macOS lowerer lacks `wait` and `wake` | Coda |
| Registers of devices | A mapping and volatile access | Coda, #3537 |
| Processor features beyond AVX2 | [Additional feature names and tests](../../coda/graph/features.md#what-is-not-there) | Coda |
| A callback from C | The address of an export, and lowerers that take `"all"` | Coda, [gap 1](../../coda/.x/spec/overview.md#10-what-is-missing-for-all-of-lyren) |
| Interrupts, `data`, addresses and the status of a failure on a board | A table with handlers, a copy of `data` at the start, the base, more numbers for the word that is left | Coda |
| Floats to and from C | The registers for them in the bridges | Coda |
| Some records as a result of C | A second result at the boundary | Coda |
| Exports with a signature, native libraries with a memory | A tool that reads the first. The object files for C refuse a memory | Coda, [proposed](../../coda/.x/spec/host.md#32-exports-with-a-signature) |
| Bound of the stack on a board | The lowerer does not ask for it | Coda |
| Two libraries linked into one memory | Data that can move, and a convention | Coda, gap 3. Until then each has its own memory, and they meet at exports |
| A recursion without a bound, memory for work behind `k`, a place of run-time size | The inferred [`fail stack_full`](../.x/spec/31-cost.md#depth-and-effects) | Lyren, the checker. Decided in [#3575](https://github.com/lyren-lang/lyren/issues/3575) |
| Recursive `async` functions, `spawn` in a helper | A check of the states that are kept. It accepts a function that awaits itself today | Lyren, the checker. Decided in [#3582](https://github.com/lyren-lang/lyren/issues/3582) |
| Texts with holes | `oom` for a full text space | Done for the holes of an owned text on both paths. A text from the host and the digits that `debug` prints still end the program ([data.md](data.md)). Both paths ask the provider of `with alloc` ([#3566](https://github.com/lyren-lang/lyren/issues/3566)) |
| A copy without a request of a `nat` whose range the checker knows but which may take more than 62 bits, as in `let n := nat b; (n, n)` for a `u64` | A number of a wider form in line. [exact_uses.lyr](exact_uses.lyr) copies the digits into a block for each owner but the last, and asks the provider in place for it, as `nat b` itself does. A closure that may leave the block of such a number is refused. The checker refuses any other second owner ([#3597](https://github.com/lyren-lang/lyren/issues/3597)) | Coda (`exact_left_closure`) |
| `dyn` | How a program makes, calls and stores one. A use is rejected | Lyren, [#9318](https://github.com/lyren-lang/lyren/issues/9318) |
| `ref_cell` | Its operations, its guards and the answer on a conflict. A use is rejected | Lyren, [#9316](https://github.com/lyren-lang/lyren/issues/9316) |
| `mem.reserve`, pinned places | The form of a layout, the use of a block and its end. A use is `unsupported type` | Lyren, [#9317](https://github.com/lyren-lang/lyren/issues/9317) |
| `decimal p s` | How a program makes and computes one. A use is `unsupported type` | Lyren, [#9354](https://github.com/lyren-lang/lyren/issues/9354) |
| Rounding with a mode that the source names | The names of the operations and modes. `T.round` is nearest with ties to even | Lyren, [#9353](https://github.com/lyren-lang/lyren/issues/9353) |
| Conversions to `float 16` | A name for that destination. Conversions from it work | Lyren, [#9352](https://github.com/lyren-lang/lyren/issues/9352) |
| Bounds that a source states, chapter 31 | How a source writes a contract on a subject | Lyren, [#9355](https://github.com/lyren-lang/lyren/issues/9355) |
| A header in front of a block, with a provider of the program | A place for that state outside of the request, which [may not grow](../.x/spec/25-placement.md#what-the-provider-observes) | The lowering. Decided in [#3598](https://github.com/lyren-lang/lyren/issues/3598) |

These are refused by the designs themselves:

| Program | Why | What does it instead |
| --- | --- | --- |
| A function that [holds one of its own kind](programs.md#functions-as-values) and leaves its caller | Its captures have no fixed size and no storage was supplied | A package with explicit storage, pending [#9428](https://github.com/lyren-lang/lyren/issues/9428) |
| A place in a state whose size is [found while it runs](programs.md#places-of-a-size-that-is-an-input) | The state would grow after somebody has its address | A vec |
| A cleanup whose need of room does not follow from its value | It could be refused in the middle | A bound in the type |
| A pointer that is [computed without a known origin](hosts.md#3-pointers-of-the-program-and-of-c) | Its bounds are not known | A loan or a mapping as the origin |
| An address that foreign code keeps, a system call with six inputs that reads through addresses in several places | The lowering states no [`!memory`](../../coda/graph/imports.md#what-a-module-promises) yet | Copies into one range |

These proposed lowerings have a cost that later work could reduce:

| Subject | Proposed lowering | What would be better |
| --- | --- | --- |
| Memory of C | A system call or a copy for each access | `ptr` in owned memory (F2) |
| An index that was proved | A comparison whose other edge is `trap` | Certificates (gap 4) |
| A program with more than 4 GiB | A request that does not fit is `oom` | Owned memory |
| A function out of many | A `switch` | References in memory (gap 2) |

Owned memory (step P3) is therefore a matter of speed and of checks by the verifier, and
no condition for the language. It can take over one type after the other, by the type
alone.

## 3. Subjects without a text of their own

### Numbers

| Type | Lowering |
| --- | --- |
| `f32`, `f64` | The [floats of Coda](../../coda/graph/floats.md), one operation for one. A [conversion to an integer](float_casts.lyr) is compared first and is a failure outside of the range |
| `f16` | [Now](half_floats.lyr) for the operators, comparisons and places that the checker takes. Computed in `f32` and rounded to 16 bits after each `+`, `-`, `*`, `/` and square root. 24 bits are enough for that to be the same as rounding once. Not so for `fma`, and not for a conversion from `f64` or a wide integer, which works on the bits directly |
| `f128`, `fma` | [Now](quads.lyr), as far as the checker takes `f128`: no hole of a text, no conversion and no pattern. A value is two words. [One function](quad_rt.lyr) computes `x * y + z` for every format, with a product of 256 bits, and rounds once. Sums and products of `f128` are cases of it. A division takes one bit of the quotient in each of 128 turns |
| Integers of 65 to 65,535 bits | [Now](README.md#supported-fragment). Words of 64 bits, the lowest first. Up to 16 words are values, and more are a place in the frame. Products use halves, since Coda has no high half for 64 bits |
| `nat`, `int` | [Now in a program](README.md#supported-fragment), without division, which the checker does not take yet. One word for a small number, else the address of a block with length and digits. The digits never change |

A use of a `nat` that reads borrows the digits, and the last use takes them. A second
owner, as for both parts of `(x, x)`, needs checked bounds that give each copy a fixed
inline form, see [chapter 15](../.x/spec/15-numeric.md#ownership-of-digits), decided in
[#3597](https://github.com/lyren-lang/lyren/issues/3597). Without them the value
moves. So the lowering counts no owners of digits. Only `nat.copy`, `int.copy` and a
second owner of more than 60 bits [copy them](exact_convert.lyr), into a block of the
provider in place.

| Type or operation | Lowering |
| --- | --- |
| `rational` | [Now in a program](README.md#supported-fragment). Two exact integers without a common divisor, the lower one positive, computed as `int` with its requests |
| `decimal p s` | An integer that holds p digits. The scale is in the type. A product is computed at double width and rounded once |
| A rounding that the source names | Library code on the bits of the exact result. Coda rounds to the nearest only |
| An operation that reports flags | The same code compares the exact and the rounded result. No register of the processor is read |
| Contraction in the fast profile | Now: none is done, which the profile permits. A `fast` type of every format has the words and the operations of the strict one, and the list of decisions is empty |

### Erasure and evidence

- What is used 0 times is no input, no capture and no field. Its argument is still
  evaluated if it has effects.
- Now: a proof that a call gives, as `{h := refl}`, a witness or a [lemma](../elaborate/propositions.md#lemmas),
  is gone. `decide p` is the `bool` of `p`, and the arms `yes h` and `no k` switch on it.
- Evidence that is known at the use is part of the key, and its methods are direct calls.
  Now for a constant that is a record of functions without captures and of values that
  take no work, see [evidence.lyr](evidence.lyr). The function names the constant itself,
  and `optimize` drops the input. This also holds where a function hands its own input on.
  A local dictionary, a field of another one, and a dictionary of functions that an
  instance makes are inputs as before. So is each one that is new behind 256 instances.
- Evidence that comes as a value is a record of functions, in the tagged form.
- The proposed [package](programs.md#6-instances) for `dyn` would use one
  `switch` for each method.

### Constants

A constant is evaluated [once, before whoever uses it](../.x/spec/18-interfaces.md#loading-and-coherence).
A constant is pure and ends, so a program cannot see when that happens, only what it costs.
Now the first loan of a constant in memory [keeps what it made](constants.lyr), an array
as well as a record or a tuple that has one, and so does that of a joined text in a program.
The first use of a number, or of an option, result, tuple or record of numbers, whose value
[takes a recursion](costly_constants.lyr) keeps it too. In a program this also holds between
[threads](shared_places.lyr). Any other use evaluates the constant again, which takes no
recursion.

Only values without an identity can be constants: numbers, texts, arrays, functions, and records, tuples and options of those, such as
a dictionary. A function that captures, as `adds 2`, is
[made where it is named](programs.md#functions-that-a-call-makes).

- If the build can evaluate it, as it does for `comptime`, its bytes are `data` or a literal.
  An address in it that has 8 bytes [gets the base](hosts.md#2-addresses-in-memory) at the start.
- Any other has a place in flat memory, which its first use fills. So one that nobody
  comes to costs nothing, and one that needs another fills that first. Nothing drops them
  at the end, as in the [evaluator](../interpret/ownership.md).
- Now a library does the same on one thread. If several threads of a host may call, the word
  has to go from *empty* to *busy* by `atomic_cas` and then to *full*, as it does between the
  workers of a program, and a second caller waits. That is still a design.

### Texts

- A literal is `data` and is never given back. `str` and `bytes` are an address and a
  length, as a slice is, so a part of a text is one too.
- A `string` is a vec of bytes, and `string.view` lends what it holds.

### Iterators

Today the state of a stage and the function that it captures lie in the frame that
[calls its maker](programs.md#functions-that-a-call-makes), so a pipeline asks for no block
and `fold` over it is one loop. Each pull goes through the dispatcher of its function type.
Each stage has a type of its own, so its dispatcher has one arm unless two sources share
the type, and `optimize` leaves direct calls. Small stages end up in the body of the loop.

`from`, `map` and `fold` over 100 million numbers became one loop without a call on x86-64
Linux. With a function of another type in each place it took 0.10 s, as the loop written by
hand did. With `x * 3` and `x ^ 5` in two stages of `u32 -> u32` it took 0.20 s. There a
function is a word that tells which of the two it is, and each turn loads and tests it.
A callee that [can fail](known_callees.lyr) is part of the key of an instance and has no
such word, but it passes its environment alone, so other functions need that form first.

The state of a stage has three times the type of the one before it. A type of 16,384 nodes
or more is refused with `unsupported generic`. [`long_chain`](../../tests/compiler/coda/next/iterator_programs.txt)
has five stages. With a sixth `map` of the same kind it compiled in a local run and gave
the value of the source, and with a seventh it was refused.

An `iter a` is a state with a function that pulls. The design makes each known function
part of the key, also where two share a type, and keeps the state as a product in the
frame. One whose stages are not known is a tagged sum, or a package
if the source supplies the storage.

### Operations of the host

An operation without `async` is an import: a [system call](../../coda/.x/spec/host.md#3-imports-and-exports)
on Linux, a function of `libSystem` on macOS, one of WASI there. The number of an error is
turned into the answer that [the library](../elaborate/host.md) promises, so nothing traps.
Arguments come from the services of the start code. If a [link](suspension.md#links)
answers the operation, that is called instead.

### Places without a value, bit fields and `ref_cell`

- `let slot : t := mut mem.uninit` is a place in the frame, and every field of it is in the
  state *moved out*. The first write makes an [entry](programs.md#who-owns) and drops
  nothing. Where two paths meet and only one wrote, a word says so. An exit drops the
  fields that are live, and no destructor of the whole runs before all are there.
- A match, a block or an unsafe scope that lends a place gives its address: each end is
  lowered as a place, and the ends join in one word ([lent_ends.lyr](lent_ends.lyr)).
- A pattern over an element or a field behind a loan that owns something leaves the part
  there. Each name gets a copy with its own arrays ([lent_elements.lyr](lent_elements.lyr)).
  That goes for an array behind a box and in a case, too. A name for an owner or a cell
  is refused with `unsupported memory`.
- A letter for `mut t` stands for `ref (mut t)`, the loan as a value of one word
  ([lent_letters.lyr](lent_letters.lyr)). A function with `mut t` in its own type takes and
  gives the same word, so it can go to such a letter.
- An exclusive loan of an array or a vec can be a part of a tuple or an option. One of a
  word, and a part that names the array and no loan of it, is refused with
  `unsupported expression`.
- A bit field has a word that holds it, a shift and a width. A read is a shift and a mask.
  A write reads the word, puts the bits in and stores it, so the neighbors keep theirs. It
  has no address, and a loan of it is refused. In a register of a device the declared
  contract says whether such a write may read.
- `ref_cell a` is a word and the contents. The word counts shared guards, or is −1 for an
  exclusive one. A borrow that conflicts is an answer and no trap, and so is a count that
  would not fit. A guard is a value with a destructor that sets the word back.

### Bounds

[Chapter 31](../.x/spec/31-cost.md#composition) counts even failed attempts
and hidden calls. Check the source contract at specialization, then inspect
all paths from `main` and every export before `optimize`, including cleanup.
Inlining can hide a call to the allocator. Validate the physical bounds again
[after lowering and linking](../.x/spec/31-cost.md#validation-and-display).
A pass must preserve the guarantee even when it changes the calls.

| Quantity | How it is counted |
| --- | --- |
| Allocation attempts | Count each provider request, including arena suballocation, and every internal dynamic reservation without a provider. Record successes separately |
| [`no_alloc`](../.x/spec/36-freestanding.md#capability-ladder) | Reject any reachable dynamic reservation or unknown requirement. Fixed local and static storage are allowed. A provider count of zero is insufficient |
| Bytes asked for | Include the layout, header and rounding of each request or internal reservation |
| Live bytes | Two numbers for each function, as chapter 31 composes them: the high water, and what is left at each exit. A block that a result hands out counts for the caller |
| What is left at an exit | The entries that go out with the result or into a longer lived place. Counted owners in a cycle make it unknown |
| Work, stops | The longest way in units of Coda, and the number of points. One poll counts its own stack, and the state counts for whoever holds it |
| Peak of the stack | On Linux the lowerer knows its [bound](../../coda/machine/README.md#the-bound-of-the-stack) and has to report it. The room, and the region for places of run-time size, are added. For a board the machine stack and the frames of `main` and of each priority are added, with what the processor saves itself and one fault |
| Bytes of the program | The finished file, by parts and by the root that needs them |

- A [handler](suspension.md#two-checks-for-resumption) whose clause ends with
  `k` can use a fixed frame link. A reachable `LATER` that saves work in
  a fresh block defeats `no_alloc`, even if the provider count stays zero.
  Count the block until the work runs or the handler discards it.
- A bound can be a formula over the inputs, as `requests <= n`. The sum is then a formula
  too, and is compared for all values, as an index is.
- The state of a loop is passed by value, owners included. A state with a loan, a cell or an
  array is refused with `unsupported expression`, since a turn would copy it.
- The number of turns of a loop is not visible here. [Step 0](programs.md#9-order-of-work)
  hands over those that the proof used. A loop without one makes the quantity unknown.
- An import counts as unknown for each quantity that its reviewed contract does not name.
  `malloc` is thus no way around `no_alloc`.
- Unknown never meets a bound. The build ends then, with the place of the contract.

The filter writes these numbers into a list beside the module, with what it assumed. The
[cost views](../.x/spec/31-cost.md#validation-and-display) and `^?` read that list.

### From code back to the source

A list beside the module has the ranges of source text for each *place*: a function, a block,
and in it an instruction or the ending. A store, a `check`, a call without a result and a
jump have no value, but `cell := x` still needs its range. The list is no part of the
module, so the code is the same with and without it. [origins.md](origins.md) has what
`coda_finish` writes now, one range for each place.

- One place can have several ranges: the use, the macro that wrote it, and the definition
  of an instance. A segment of a [state](suspension.md#3-the-state-of-a-computation) names
  its function and its point, so a debugger can show the chain of awaits apart from the
  stack.
- A second list has the variables: from which place to which one a value or a place in the
  frame holds one, or which part of it. Where nothing holds it, it is not available.
- A pass of `optimize` moves and removes places. Each one has to give a list from old to new
  ones, and the lists are applied one after the other. A place that is gone has no
  range, and is reported as such. Until the passes do that, a build that wants the list
  leaves them out.
- The lowerer adds which bytes of the code belong to which place. It already
  [prints](../../coda/machine/README.md#print-the-spots) where a value lives.
- From these lists a tool writes DWARF, a source map, or the views of
  [chapter 45](../.x/spec/45-inspection.md). Each list names the build by a hash of the
  finished file. The addresses are relative to its start, and for WebAssembly to its code.

| View | From |
| --- | --- |
| `size` | The finished file, and which root reaches a function |
| `layout` | The [layouts](programs.md#layout) that the filter used, with the form of addresses |
| `cost` | The list of [bounds](#bounds) |
| `asm`, `ir` | The bytes, the module before and behind each pass, and the lists above |
| `optimization` | Map the existing [pass reports](../../coda/graph/README.md#optimize-a-module) and refusals back to source ranges |
| `build` | The keys of instances and lowered functions that were used again |

### What a program is still refused for

These programs pass the checker and get a refusal here. The first table has what should
stay refused as long as the chapter reads as it does.

| Refused on purpose | Chapter |
| --- | --- |
| A `main` with an input, or one that gives a function, a cell, a provider or evidence of a processor feature, also inside of another value (`cell_entry`, `name_passed`, `stored_shown`, `feature_default`), and a file whose `main` is a type or that has none. The host has nothing to give it and no way to show it | [30](../.x/spec/30-execution.md) |
| A second use of a `nat` or an `int` without checked bounds. The first one took the digits ([#3597](https://github.com/lyren-lang/lyren/issues/3597)) | [15](../.x/spec/15-numeric.md#ownership-of-digits) |
| A pointer to a place that has ended or has no name, and one to a register (`pointer_unnamed`, `ptr_child_moved`, `ptr_register`) | [23](../.x/spec/23-provenance.md), [36](../.x/spec/36-freestanding.md) |
| A write of a function through a pointer. What it captured may end before the place | [23](../.x/spec/23-provenance.md) |
| A rest of `comptime` (`stages`, `built`, `width`). It belongs to the stage before this one | [52](../.x/spec/52-comptime.md) |
| An owner that a handler wants back from a clause that is cancelled, but for one box. No chapter says yet what it has then ([#9674](https://github.com/lyren-lang/lyren/issues/9674)) | [28](../.x/spec/28-computation.md) |
| A state of a loop with a loan, a cell or the header of a vec, which are places of the frame (`loan_past_turn_twin`, `loop_next_cell_mutated_twin`, `loop_next_vec_arena_twin`). A box or a recursion does it instead | None. The limit is [ours](iterations.lyr) |
| More than a table holds: 512 instances of a function (`generic_many`), a type that triples at each call (`partial_grown_twin`), 65 nested boxes (`box_levels`), the steps of a text or a record (`text_full`, `record_many_parts_twin`) | None. The limits are ours |

The second table has what is only not built. No chapter speaks against it.

| Not built | Example |
| --- | --- |
| A function that leaves the frame of its maker, [with a function in its environment](programs.md#functions-that-a-call-makes), with more than 512 bytes or with a loan of a place in that frame | [`left_inside`, `left_too_large`, `left_with_a_loan`](../../tests/compiler/coda/next/program_refusals.txt) |
| A function value that goes through a generic `same : a -> a` in the recursion that makes it. Without the recursion, or with the type written out, it runs | `closure_same` |
| An array with a letter for its count that a pattern takes out of a tuple with the number | `nat_identity_from_tuple_twin` |
| An `async` function whose state would hold itself ([#3582](https://github.com/lyren-lang/lyren/issues/3582)) | `turn_words`, [`task_recursion`](../../tests/compiler/coda/next/program_refusals.txt) |
| A letter that hides a failure of a function behind another letter. A value of the letter's type is called without a column for that failure, so it would be lost. To take it, the lowering has to show that each function that reaches the letter has the same failures in its row, and that each call of it, also in another instance, asks for exactly these | `letter_hides_failure_composed_twin`, `letter_input_hides_failure_twin` |
| Forms of types that instances do not carry: a function on types for a letter, a type `type 0` below that of its place, a local that names a type, a record of functions whose letter is a handler | `type_function_constant_twin`, `type_above_its_place_twin`, `local_hides_type_twin`, `handler_input_in_record_twin` |
| A constructor of a sum that holds itself as a value, which would ask for a block, and `println` as one. `\| s -> println s` runs | `closure_constructor_slots`, `println_as_pure_callback_twin` |
| A `spawn` in a turn of a loop whose task gets a name. Nothing shows that its place is free at the next turn. `(spawn f).await` runs | `task_left_by_turn_twin`, `task_of_last_turn_twin` |
| A task that takes an owner out of a place that others use later | `exchange_beside_task_twin`, `lent_then_taken_by_task_twin` |
| `join` of a task that `spawn` made, in place of a future | `task_abandoned_join_text_copy_twin` |
| A reader of an `rw_lock` beside a future or in the rest of a scope | `rw_reader_beside_future_twin`, `rw_reader_in_rest_twin` |
| `debug` of a `vec`, and the loan that `debug` of a `mut` gives back | `debug_vec_moved_twin`, `debug_copies_mut_twin` |
| A loan of a record that a pattern takes out of a lent record with other parts | `rows_lent` |
| A vec whose elements have one value only but a word each. The evaluator does not run it either | `vec_sole` |
| A numeral with an exponent of more than 64 bits. The evaluator reads none either | `wide` |
| [Type descriptions](programs.md#types-without-an-instance-of-their-own) for a recursion whose types grow at each turn. No program that ends needs them | `ends_at_larger_type`, which `lyr check` rejects, and `lacking_end`, a sum whose constructor holds it at a larger type |
| Pointers to boxes and sums that hold themselves, to integers of an odd width and to what a task captured. The evaluator does not run these either, so nothing says yet what they give | `ptr_box`, `lent_written`, `ptr_odd_width`, `ptr_child_captured` |
| A pointer to an input `ref t` of a partial application | `ptr_kept_loan_first` |

## 4. How this list was made

Six readers compared the original designs with the chapters. Two reviewed
a revision and found 29 further problems. The author reported models of
[drops without recursion](programs.md#drops-without-recursion) and both ends
of the region for [places of run-time size](programs.md#places-of-a-size-that-is-an-input).
Those models are outside this checkout.

Hand-written modules exercised [frames](programs.md#calls), the lower end of
the region, the [argument swap](programs.md#replaying-the-swap) and [machine
addresses and records of C](hosts.md). The [resumption examples](suspension.md#two-checks-for-resumption)
check the evaluator's values. The proposed lowering and its resource checks
still need tests as each step lands.
