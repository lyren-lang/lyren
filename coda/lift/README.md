# Programs of C0 as modules

C0 compiles S0 to a [B0 image](../../lyren/bootstrap/b0/README.md). The lifter
reads such an image and writes the program as a module of
[Coda](../graph/README.md). So every tool of this repository can run in the
interpreter of Coda, go through its passes and become a
[program for a processor](../arch/README.md), and C0 stays as it is.

```sh
lyr build //coda/lift:lift --profile release
lyr build //coda/graph:evaluate --profile release
lyr build //coda/graph:verify --profile dev
lyr build //coda/graph:coda_asm --profile release
P=.work/release/coda
"$P+lift/lift" < .work/dev/coda+graph/verify.b0 > verify.cw
"$P+graph/coda_asm" < coda/examples/sum.coda > sum.cw
{ echo '600000/1000000000 main'; cat verify.cw sum.cw; } \
  | "$P+graph/evaluate"
```

This runs the verifier in the interpreter, on an example. It prints `return`,
since the example is valid, and `spent` with the number of records that the
image runs.

An `F` in front of the image asks for a module that counts no units. It has no `spend`,
so nothing ends it for lack of them. `lyr build` asks for
[a program of the full dialect](../../lyren/generate/program.md#through-coda) so, since
[Lyren gives none a budget](../.x/spec/memory.md#11-budgets).

An `M` asks for a module that calls the [library of macOS](#on-macos) and not Linux, a
`W` for one that calls [functions of Windows](#on-windows), and an `I` for a [command of
WASI](#in-a-command-of-wasi). The letter stands behind the `F` if both are there.

An `E` asks for the first allocation of a program at the end of its memory, if `main` makes it
before anything else and its size is a literal. The others then end in front of it. An index
behind that array is an address behind the memory, so WebAssembly [needs no
check](../graph/webassembly.md#checks-that-the-engine-makes) for it, and neither does
[x86-64](../arch/x64/README.md#checks-that-an-access-makes). `lyr build` asks for this in a
module for WebAssembly and in a program of the full dialect for Linux, which works in one array.
A program that starts [workers](#workers) keeps its array in front, since each of them has a
copy of the used bytes, and these are counted from the start of the memory. The `E` stands
behind the `F` and the letter of a system.

An `R` says that only `read` takes the input of the program, though it has
[imports that could](#processes). So the module reads ahead. The boot says that of
[`optimize`](../graph/crew.md), whose processes read only their own pipes once they are
several. It stands behind the `E`.

A `P`, a number of pages and a line feed in front of the image ask for a module with that
`memory`, instead of the pages of the image. It stands behind these letters.
Only the field changes. The allocator still ends where the image has it, so with fewer
pages a program can trap on memory that it was given. The changed runs of `lyr`
[ask for 4,096](../../lyren/build/optimize.lyr) this way, and so does the boot for the
[lowerers](../machine/README.md#a-wide-turn), since the budget of a module grows with its
memory. [`optimize`](../graph/groups.md#a-wide-request) gets 8,192:

```sh
{ echo P4096; cat .work/dev/coda+graph/verify.b0; } | "$P+lift/lift" > verify.cw
```

## Wire v2

The module is one of [Wire v2](../graph/wire.md), with the bytes that
[`coda_asm`](../graph/asm.md) makes of its text.

[out.lyr](out.lyr) takes each instruction during the walk through the image. The tables of
names, signatures and constants stand in front of the code, so the lifter keeps the bodies
until the end of the walk and leaves gaps for the numbers that it learns last. It says
whether everything fits before it writes the first byte, so a refusal stands alone. The
tables take 5 MiB.

For a call, a return or an edge, the [walk](body.lyr) and the
[joins](joins.lyr) can skip a whole operand list when each visit would
do nothing. Literals are operands, so neither round needs to give them
instruction numbers, and only the second round writes the operands.
The first round still compares the values at joins and counts the work
of each segment.

During the walk, [wire.lyr](wire.lyr) gives each distinct 32-bit word one
row. Constants at a regular spacing can land in just a few initial slots.
On a collision the search moves from `s` to `5 * s + d` modulo 32,768,
with an odd `d` from the word's hash. One move changes the slot by an odd
number. Doubling a run of `n` moves multiplies the displacement by
`1 + 5^n`, which is 2 modulo 4. So the search returns after 32,768 moves
but not after half as many. It visits every slot, and at most 16,384
are occupied. Only the key in the row decides equality.

Once the last body is written, the [tables](wire_tables.lyr) can use the
space of the [record index](room.lyr). Already ordered keys need no work
after one scan. For fewer than 256 entries a heap avoids the setup of
counting by byte. Larger tables take four stable passes from the low byte
to the high byte. Each key travels with the address that needs its final
number. Four passes leave the entries back in their original buffer.

## What becomes of an image

An image of C0 starts with 246 records: a trap, seven routines and the entry.
They are always the same, but for the two around the call of `main`, which
depend on its type. The functions of the program follow. The module has a
function `main` for the entry, `alloc` for the routine that takes memory, and
`fN` for the function whose first record is N.

The [reader](image.lyr) checks for space once per five-byte record.
After the opcode it reads the low and high halves of the operand in
little-endian order. Only the boundary between records can end the
image. The reader checks every opcode, reserved operand and target,
including those in unreachable code. The [body walk](body.lyr) then
uses the opcode directly and reads an operand only when needed.

The [record table](room.lyr) starts at zero and has two bytes per record.
[Finding the functions](functions.lyr) puts the function number at each
head. Looking for the return also finds any jump back to the start of
the body. A mark at the second frame record then tells both walks to open
a loop. Neither walk needs to search the body again for that jump.

The sweep for result counts reads each [B0 opcode](../../lyren/bootstrap/b0/)
for its effect on the height of the stack. A call looks up its target once
and needs its inputs even before the sweep knows its results. The sweep
records stack heights at forward branch targets. [Joins](joins.lyr) can
replace those heights. Both start after the two frame records, and the
four kinds of entry have disjoint numbers. The image reader checks the
record bounds first. A call to a body still fails at the caller.

The sweep stores a height of `h` words as `h + 1`. Zero means there is
no known path. For a known effect that takes `t` words and gives `g`,
the remaining `h - t` must fit in the interval from zero up to but
excluding `1024 - g`. One unsigned comparison checks both ends. A
shortfall wraps near 2^32 since no call takes more than 63 inputs.
Results fit below 254, so subtracting their count from 1024 is safe.
An unknown result needs only the input check before waiting.

A join keeps the stack of the first incoming way. Each later way
marks the positions where its values differ from that stack. A mark
lasts for the rest of the walk, so count each position just once and
keep the lowest marked index. These are the number of block inputs
and the length of the common prefix. Open the block by copying the
saved stack and defining an input at each marked position in order.
The [three ways through a tuple](../../tests/compiler/coda/lift/programs/incoming.lyr)
show how the same position can differ twice.

[Frame slots](values.lyr) have a prefix of at most 126 bytes, two per
value. A walk starts with an empty prefix. A store past the end fills
the gap with `nothing`. A read outside the prefix sees `nothing` too.
At a join, any slot beyond the shorter prefix has no value on at least
one way. Keep the shorter length and compare the slots inside it, where
two constants can still have the same word under different numbers.
Opening the join restores that length along with the saved slots.

When a literal gives the offset for the very next slot read or write,
the [walk](body.lyr) can use it directly. The literal still takes a
value and one word of stack space for the limit checks. Charge the same
segment for both records and the work of the routine. If a branch leads
to the call itself, open the join first. Another way may supply a
different offset, even when the literal just before the call is valid.

The [value stack](values.lyr) keeps two adjacent 16-bit counts. The
height comes first, then the number of values. A literal offset and its
call add one value and change the height by one, up for a read or down
for a write. After checking the limits, add `65536 + 1` or `65536 - 1`
to the pair. Neither change carries or borrows across the two halves.
A swap exchanges two value numbers without changing the height. A
binary result replaces the lower operand, and a call drops all its
inputs with one subtraction.

At a function or loop entry and after a call, a group of `n` new
words takes consecutive value numbers and consecutive places in the
module. The first numbers in the two sequences can differ because a
literal has a value number and no place. For a group of two or
more, check the three limits once, add `65537 * n` to the paired
counts and advance the count of places by `n`. Write two stack entries
at a time and a single entry for an odd last word. A group that
would cross a limit takes the original steps in order so the same
failure comes first.

| In the image | In the module |
| --- | --- |
| A slot of a frame, a word on the stack | The value itself, without any instruction |
| A place where several ways meet | A block. Its inputs are the words of the stack that are not the same on all ways |
| A jump back to the start of the function | An edge back to a block, so a loop |
| A jump to another function, behind the end of the frame | `tail` |
| A call of a function that never returns, also as the last one of a function that can | `call`, and the block ends with `trap` |
| A branch to the trap | `check` |
| The index of `get` or `put` | `lt_u` with the size, `check`, `add`, and then `load8` or `store8` |
| The index p of `get4` or `put4` | p + 3 as an `i64`, `lt_u` with the size, `check`, `add`, and then `load32` or `store32` |
| The sum of sixteen digits that programs of S0 write for [the bits that two words share](../../lyren/std/num/masks.lyr), 351 records | `and` |
| The function of programs of S0 that [multiplies two words](../../lyren/generate/lowering.md) in parts of 16 bits and gives both halves, 92 records | `extend_u` of both, `mul`, `wrap` for the low half, `shr_u` by 32 and `wrap` for the high one |
| The function of programs of S0 that gives [2 to a power](../../lyren/generate/bits.lyr) below 32 as a factor for each bit of it | `shl` of the literal 1. The function takes the power modulo 32, as `shl` does |
| A function that only [copies](copies.lyr) bytes or words of a value, a turn for each, behind an `F`, from the first one on or from the last one | A way in front of the loop with one `copy`, where both parts lie inside of the value and no turn reads what one before it wrote. Else the loop runs as it is, a trap included |
| One of the [fourteen functions](#words-of-64-bits) of programs of S0 that compute with the halves of a `u64`, behind an `F` | One instruction for words of 64 bits, with `extend_u`, `shl` by 32 and `or` around its inputs and `wrap` and `shr_u` by 32 behind it. The function has no `enter` and no `leave` |
| One of the [fifteen functions](#floating-numbers) of programs of S0 that compute one operation on an `f32` or an `f64`, behind an `F` | `from_bits` of each, one instruction, and `bits` if the result is such a number |
| A byte that is stored or written | A `check` that it is less than 256 before it |
| A word of a sum or a list in the arena | `load32` or `store32` |
| The two bytes at address 0 that count the free bytes for frames | A room of 64,512 bytes, with `enter N` and `leave N` for a frame of N bytes, and `room` where `slack ()` reads them |
| The first allocation of the program, behind an `E` | A literal, the end of the memory less its size |
| A later allocation of 0 bytes, as for a text without letters | The `load32` of the place where the arena goes on |
| The units that the records take | One `spend` for each segment, or nothing behind an `F` |

No function of an image says how many words it gives back. The lifter follows
its records to the end, starting with the last function. A call with an
unknown result stops one path. The [sweep](functions.lyr) records the lowest
and highest caller that reached such a call for each callee. It uses 4,081
rows of the segment table before the measured walk initializes the counts.

When a result becomes known, callers below the callee in number still have
their turn in this sweep. Higher numbers go into the next sweep. A path can
change only when one of the results it needs becomes known. The two ranges
may include extra callers but preserve the descending order and the first
refusal. A chain calling the preceding function now takes linear work for
fixed size bodies. Widely separated callers can still span most functions.
When no range remains, every path to a remaining return goes through an
unresolved call. These functions never return.

The result byte reserves 254 for a function that never returns and 255 for
an unknown count. A return of 254 or more words gives `unsupported record`
at the return. [C0 products](../../lyren/bootstrap/c0/core/README.md) have
at most 62 words.

A segment is a piece of code that runs as a whole unless it traps. It begins
with a function or a block, behind a call and behind a byte that was read or
written.

## Words of 64 bits

S0 has no word of more than 32 bits. A program that the
[generator](../../lyren/generate/README.md) writes passes a `u64` as two words, the low
one first, and calls a function of its
[runtime](../../lyren/generate/runtime_integers.lyr) for each operation.
[wide.lyr](wide.lyr) knows these by their records:

| Function | Instruction |
| --- | --- |
| `wide_sum`, `wide_difference`, `wide_product` | `add`, `sub`, `mul` |
| `whole_product`, which gives four words | `mul` and `mul_high_u` |
| `wide_quot`, `wide_rem` | `div_u`, `rem_u`, which trap at a divisor of 0 as the function does |
| `wide_below`, `wide_same` | `lt_u`, `eq` |
| `wide_and`, `wide_or`, `wide_xor` | `and`, `or`, `xor` |
| `wide_up`, `wide_down` | `shl`, `shr_u`, whose count is modulo 64 as in the function |
| `wide_at`, `wide_put` | `load64`, `store64`, behind the `check` of the last byte |

The ways through one of them run different numbers of records, and the instruction
counts none. So only a module without a budget has them, which is one behind an `F`. A
function that differs in one record stays what it is, as
[halves.lyr](../../tests/compiler/coda/lift/programs/halves.lyr) shows for each of the
others. The two of the division go through twelve more, and
[shapes.lyr](shapes.lyr) has the records of all of these as texts. If one of them is not
as it stands there, the division stays, too, as
[quotients.lyr](../../tests/compiler/coda/lift/programs/quotients.lyr) shows. [`fold`](../graph/shorter.md#halves-of-a-word) then takes the halves away
wherever one instruction hands its result to the next one.

## Floating numbers

S0 has no floating numbers either, so a generated program computes on their bits with the
functions of [runtime_floats.lyr](../../lyren/generate/runtime_floats.lyr). A number is
one word at `f32` and two at `f64`:

| Function | Instruction |
| --- | --- |
| `f32_sum`, `f32_difference`, `f32_product`, `f32_quotient` | `fadd`, `fsub`, `fmul`, `fdiv` |
| `f32_below`, `f32_equal`, `f32_at_most` | `flt`, `feq`, `fle` |
| `f64_sum` and so on | The same at `f64` |
| `f64_root` | `fsqrt` |

They round to nearest with ties to even, keep subnormal numbers and give the one NaN that
[Coda has](../graph/floats.md), so each bit of a result is the same. Such a function goes
through up to thirty others. [reals.lyr](reals.lyr) has the records of the 49 in question
as texts in the language of [shapes.lyr](shapes.lyr), and a function with one other record
somewhere stays what it is.

Nobody writes these texts. [write_reals.lyr](write_reals.lyr) makes them from the image of
a program whose last function calls the fifteen. If C0 or one of the functions changes,
[suite 62](../../tests/compiler/coda/lift/README.md) says so, and this writes them again:

```sh
bash .x/join.sh tests/compiler/coda/lift/programs/reals.files > .work/reals.unit
lyr build //coda/lift:write_reals --profile release
"$(dirname "$(cat .work/boot-path)")/workspace-tools/c0_wide" < .work/reals.unit \
  | .work/release/coda/lift/write_reals > .work/reals.lyr
mv .work/reals.lyr coda/lift/reals.lyr
```

## Processes

The image of a program that calls the system has a
[table](../../lyren/compiler/backends/native/process_table.lyr) in front, with the first
record of each import. An import has a body that traps, and a linker puts its own code
there. The lifter writes [blocks of its own](bodies.lyr) for each one that a module can do.
Those that start another program are in [starts.lyr](starts.lyr), those that wait in
[waits.lyr](waits.lyr) and those of sockets in [sockets.lyr](sockets.lyr).
Each jump and call asks whether it goes to an import. The binder leaves these bodies
beside each other, so the range of their records answers most of the questions.
Three of them need no more than the module has or one call:

| Import | In the module |
| --- | --- |
| 4, `process_exit` | `stop` |
| 8, `host_write` | Two checks that the bytes are inside of the value, and `send` |
| 15, `host_monotonic` | A call of `clock_gettime`, which the module [imports](../graph/imports.md) as `linux 228`, a `check` that it gave 0, and two `load32` |

The others do what the [process linker](../../lyren/compiler/backends/native/linux_files.lyr)
writes in machine code. The number is the place in the table of LRPE, the longest one. An
LRP6 table has the names of files behind the clock, so its 16 is 21:

| Import | Service or system call |
| --- | --- |
| 0, `argc` | `argc` |
| 1, `arg_is` | `arg_size`, and `arg_copy` if the length is the same |
| 3, `select_output` | None. The number of the stream is at 40, and each byte goes there at once |
| 5, `host_arg` | `argc`, `arg_size` and `arg_copy` |
| 6, `host_open` | 2, `open`, always with `O_CLOEXEC` |
| 7, `host_read` | 0, `read` |
| 9, `host_close` | 3, `close`, once |
| 10 to 12, pipes, another process, `dup2` | 293, 57 and 33 |
| 13, `host_exec` | 25, `mremap`, and 59, `execve`, once |
| 14, `host_wait` | 61, `wait4` |
| 16, 17 and 20, a file in memory, a place in a file, locks | 319, 8 and 73 |
| 19, `host_command` | As 13, with the variables from `/proc/self/environ` |
| 18, `host_scratch` | None. The place and the length of the reserved bytes are at 32 and 36 |
| 21 to 27, folders, modes, removing, `rename` and links | 83, 90, 87, 84, 82, 86 and 88 |
| 28 to 32, facts, links, names and the folder | 4, 6, 89, 217 and 79 |
| 33, `host_signal` | 14, `rt_sigprocmask`, and 128, `rt_sigtimedwait` |
| 34, `host_poll` | 7, `poll` |
| 35, `host_queue` | 291, 233 and 232 of `epoll` |
| 36, `host_ring` | 425 and 426 of `io_uring`, and 25, `mremap`, for the address of a place |
| 37, `host_socket` | The [twelve calls](../../lyren/compiler/backends/native/socket_process.lyr) that it lists, from 41 to 54 and 72. Any other number gets `ENOSYS` |
| 38 to 40, below an open folder | 257, and 263 without and with `AT_REMOVEDIR` |
| 41 to 43, a [worker](#workers), its join and its result | 2052 to 2054, which only the lowerer for x86-64 knows |
| 44, `host_thread` | 186, `gettid` |

Each call from 0 to 32 but `close` and `execve` starts again if a signal comes first.
The others answer with that error, since the program knows how much of its time is left.
A range that leaves its bytes traps, and so does a path that is empty, has no zero octet
at its end or is longer than 32,768 octets with it. The answer is the low word of what
the system gives, so an error is a number from -4095 to -1 as in the image.
[edges.lyr](../../tests/compiler/files/edges.lyr),
[starts.lyr](../../tests/compiler/files/starts.lyr) and
[waits.lyr](../../tests/compiler/files/waits.lyr) try each of these on both ways. In one
point a module is stricter: a record that the system reads or fills for `epoll`,
`io_uring`, `getsockname` or `socketpair` has to lie in the bytes of the call, and the
process linker does not look.

The numbers are those of Linux on x86-64. Another target refuses a module with such an
import, or would call something else. The module names
only those that its program can call, so one of a program that writes and ends has none.
The system writes the time to addresses 16 to 31, where the image has frames and a module
has nothing.

`execve` takes lists of addresses, and a module of Coda does not know where its memory is
for the machine. So it asks `mremap` to keep the first page as large as it is. That
changes nothing and gives the address of the page. The lists stand behind the memory of the
program, for which the module has 102 pages more: 5 for the arguments, which have at most
32,768 octets, and 97 for the variables, of which Linux passes on no more than 6 MiB. The
import says `!memory`, since the system reads through the addresses. An
`arg_is` alone needs two pages there, as Linux passes on no argument with more than
131,072 octets. A page that no call uses costs nothing.

The process linker asks the system for each single byte. Coda keeps those that a program
writes until a call of the system, and [reads ahead](../system/README.md#imports). Another
process or a slice would miss what has been read. So a program that reads single bytes and
also has import 7, 9, 11, 12, 13, 17, 19, 41 or one from 34 to 37 calls a function `take`,
which reads one byte, unless there is an `R` in front of the image.
[octets.lyr](../../tests/compiler/files/octets.lyr) shows that both ways agree.

`io_uring` reads and writes at addresses that the program puts into its memory. The first
word of `host_ring` gives them. A program of Coda for Linux has its memory at a fixed place
below 2 GiB, and an image has at most 1 GiB, so each address has one word, and the lifter
checks that. These imports say `!memory`, and so do `accept` and `fcntl`, which can
get an address too.

### Workers

A program can start [workers](../../lyren/compiler/backends/native/workers.md), each on a
thread with a copy of its memory. Linux has no such call, so
[the lowerer for x86-64](../arch/x64/README.md#workers) answers the numbers from 2048 on itself.
[workers.lyr](workers.lyr) writes what a program needs beside them:

- Both threads come back from 2052. The new one gets a 0 and stores a 1 at address 60 of its
  memory, which says from then on that the code runs in a worker.
- A worker may not do all that its program may. So a test of that word stands in front of
  each such import, for one with a file only if that is 0, 1 or 2. The answer is `EPERM`
  then. A program that starts no worker has none of these tests.
- A worker has no stream for single bytes, so `emit` and `take` end it with status 3 and the
  line of the runtime.
- The answer of a join has the status in its lower half and the length in the upper one.

In a program with the table of LRPE import 37 also stands for the memory that all threads
share, with the numbers 2048 to 2051 for both the call and the module.

[lifted.lyr](../../tests/compiler/workers/lifted.lyr) runs the programs of the tests for
workers on both ways.

### On macOS

macOS promises nothing about the numbers of its calls. Behind an `M` the module imports
[functions of C](../system/README.md#functions-of-c) instead and does what the
[process linker of a Mac](../../lyren/compiler/backends/native/darwin_host.lyr) writes:

| Import | In the module |
| --- | --- |
| 0, 1, 4, 5 and 18 | The same as for Linux. For 5, in LRP4, LRP5 and from LRP7 on, the index 4294967295 with room for 4,096 bytes gives the path of the program with `getpid` and `proc_pidpath` |
| 3, `select_output` | The same as for Linux, with [`send`](#other-programs-on-macos) |
| 6, `host_open` | `open` with the flags of macOS, again if a signal comes first |
| 7, `host_read` | `read`, again if a signal comes first |
| 8, `host_write` | `write`, again if a signal comes first |
| 9, `host_close` | `close`, once |
| 10, `host_pipe` | `pipe`, then `fcntl` with `F_SETFD` and `FD_CLOEXEC` for each end. If one fails, both are closed |
| 11, `host_fork` | `fork`, once |
| 12, `host_dup` | `dup2`, again if a signal comes first |
| 13 and 19, `host_exec` and `host_command` | `memcpy` of no bytes for the address of the memory, `_NSGetEnviron` for the variables, and `execve`, once |
| 14, `host_wait` | `waitpid`, again if a signal comes first |
| 15, `host_monotonic` | `clock_gettime` with the number 6, and a `check` of the 0 |
| 16, `host_memfd` | `tmpfile`, `fileno`, then `fcntl` with `F_DUPFD_CLOEXEC`, which gives a descriptor of its own, and `fclose` |
| 17, `host_seek` | `lseek` with a position of 64 bits, once |
| 20, `host_lock` | `flock`, again if a signal comes first |
| 21 to 27, folders, modes, removing, `rename` and links | `mkdir`, `chmod`, `unlink`, `rmdir`, `rename`, `link` and `symlink`, once |
| 28 and 29, `host_stat` and `host_lstat` | `stat` and `lstat`, once. The first byte of the record becomes 4, the place of the mode |
| 30, `host_readlink` | `readlink`, once |
| 31, `host_entries` | `__getdirentries64`, once. The first byte of the records becomes 21, the place of a name |
| 32, `host_folder` | `getcwd`, once. The answer is 0 and not a length |
| 38, `host_open_below` | `openat` with the flags `0x1100100`, which are `O_DIRECTORY`, `O_NOFOLLOW` and `O_CLOEXEC` there, again if a signal comes first |
| 39 and 40, `host_remove_below` and `host_remove_folder_below` | `unlinkat` with 0 and with the `AT_REMOVEDIR` of macOS, `0x80`, once. There is no `rmdirat` |

The folder 4294967196 of a program, the `AT_FDCWD` of Linux, becomes -2 for the three
calls below a folder. Any other number stays, so -2 also stands for the folder where the
program runs, as with the process linker. A path ends with a zero octet, and the two of
`rename`, `link` or `symlink` stand in one value. Here only the second one has at most
32,768 octets with its zero octet, as in the process linker of a Mac, and not both
together.

A program asks for a file with the flags of Linux, and the bits of macOS are others. The
module takes the eight words that the process linker takes, as wholes, and adds the
`O_CLOEXEC` of macOS to each:

| Asked | Meaning | Given to `open` |
| --- | --- | --- |
| 0, 1, 2 | Read, write, or both | `0x1000000`, `0x1000001`, `0x1000002` |
| 193 | Write a new file | `0x1000a01` |
| 577 | Write an empty file | `0x1000601` |
| 1089 | Write at the end | `0x1000209` |
| 133120 | Read what is no link, without waiting | `0x1000104` |
| 133697 | The same for 577 | `0x1000705` |

Any other word is -22 without a call. The path is looked at first, as for Linux. C
declares `open` with `...`, and the lowerer [puts the mode where that looks for
it](../system/README.md#functions-of-c).

The library says -1 for a failure and keeps the reason in `errno`, outside of the
memory of the module. `__error` gives the address of that. For Coda this is an `i64`
that it can [only pass on](../.x/spec/host.md#31-types-at-the-boundary), so `memcpy`
brings the four bytes to address 16, where the time comes, too. The answer is the
reason below zero, as on Linux. Nothing between the two calls changes `errno`: the
output that waits has gone out before the first one.

`__getdirentries64` also writes the position in the folder that it began at. The library
does not read what was there, and no module does, so the 8 bytes at address 56 serve
every call. The descriptor itself knows where the next one goes on.

`send` would lose that reason, so a slice goes to the system with `write`. A module
without a `send` [ignores `SIGPIPE`](../system/README.md#how-a-program-ends), and a pipe
that nobody reads is an error of the write, as in a program of the process linker.

#### Other programs on macOS

A module that calls `select_output` or starts another program has a `send`, as for Linux.
It leaves `SIGPIPE` as it is, so a pipe that nobody reads ends the program, and a program
that it starts gets the signal as this one had it. A program of the process linker of a Mac
ignores it and gets -32 instead. The `send` of no bytes in front of `execve` goes to the
stream -1: on macOS a `write` of no bytes to a pipe that nobody reads still fails and sends
the signal, so a closed output would end the program before it starts the other one.

macOS has no `mremap`. `memcpy` gives back its target, so a copy of no bytes to address 0
says where the memory is. The lists stand behind the memory as for Linux, and the module
has 5 pages for them, and none for the variables: `_NSGetEnviron` gives the address of the
list that C keeps, which `memcpy` brings to address 16. `host_exec` passes on no variables,
as the process linker does: its list of them is the zero behind the arguments.
[`started.lyr`](../../tests/compiler/darwin/started.lyr) runs these calls on both ways.

macOS has no limit for one argument, only one of 1 MiB for all of them together with the
variables. So a module with `arg_is` has 16 pages behind the memory, which also hold the
lists.

Each import states a `stack` of 32 KiB. That is as much as the
[lowerer](../system/stack.lyr) leaves for the functions that it calls itself, and a
program [makes sure of it](../system/README.md#the-stack-of-c) when it starts.

Any other import is `unsupported import N`. The lifter looks through all calls first,
so a program that only has one in its table is fine, as each generated program has all
of them there. One that starts a worker, waits for more than one descriptor or a signal,
or uses a socket goes to the
[process linker](../../lyren/generate/program.md#through-coda).

A program that reads single bytes beside one of those calls has the function `take` here,
too, which calls `read` and starts again if a signal comes first.

[lifted.lyr](../../tests/compiler/darwin/lifted.lyr) runs these calls on both ways, and
with a library that lets a signal come first.

Only the image of a process can have more memory than 15 MiB. The last byte of its header
is then the power of two of its bytes, from 24 for 16 MiB to 30 for 1 GiB.

### On Windows

Behind a `W` the module imports [functions of
Windows](../system/README.md#functions-of-windows). So far a program can end and use its three
streams there. The lifter refuses one with any other import, with `unsupported import N`.

| Import | In the module |
| --- | --- |
| 4, `process_exit` | `stop`, as for Linux |
| 7, `host_read` | `ReadFile`, once |
| 8, `host_write` | `WriteFile`, once |

`GetStdHandle` gives the handle for the numbers 0 to 2. Any other number is a handle itself.
Windows promises that 32 bits of a handle count, so a program can keep one in a word.

A failure has the reason of `GetLastError`, and the program gets the number of Linux for it
below zero. [windows.lyr](windows.lyr) has a table of those that a program can do something
about, and any other one is `EIO`. A pipe without a writer is the end of the input.

### In a command of WASI

Behind an `I` the module imports nothing but the [services of the
process](../graph/imports.md#services-of-the-process). The [compilers for
WebAssembly](../graph/README.md#compile-a-module) know what the actions of a module are for
WASI. So a program can end, use its three streams and read its arguments there. The lifter
refuses one with any other import, with `unsupported import N`.

| Import | In the module |
| --- | --- |
| 4, `process_exit` | `stop`, as for Linux |
| 7, `host_read` | One `read`. So the program gets a byte or the end, and never waits for a second byte while it has one. [standard_input.lyr](standard_input.lyr) has it |
| 8, `host_write` | `send`, as for Linux |
| Those of the arguments | The services, as for Linux |

Preview 1 and Preview 2 take a slice in different ways, and a module has `read` in both. A
stream other than 0 gives -9 for a read.

#### Files in a command of WASI

Preview 1 opens no path by itself. Its host opens some folders before the start, and every
path begins at one of them. Its errors, its records and its rights are not those of Linux
either. All this is the work of the program: the generator puts
[program_wasi.lyr](../../lyren/generate/program_wasi.lyr) in the place of the imports for
files, and that calls the functions of Preview 1 as they are. The table of such a program is
LRPF. It has the length of LRPC and other names in the places 6 to 9 and 21 to 32:

| Import | Function of `wasi_snapshot_preview1` |
| --- | --- |
| 6 to 9, `wasi_open`, `wasi_read`, `wasi_write` and `wasi_close` | `path_open`, `fd_read`, `fd_write` and `fd_close` |
| 21, `wasi_make_folder` | `path_create_directory` |
| 22 and 29, `wasi_folder` and `wasi_folder_name` | `fd_prestat_get` and `fd_prestat_dir_name` |
| 23 and 24, `wasi_remove_file` and `wasi_remove_folder` | `path_unlink_file` and `path_remove_directory` |
| 25 to 27, `wasi_rename`, `wasi_link` and `wasi_symlink` | `path_rename`, `path_link` and `path_symlink` |
| 28, `wasi_stat` | `path_filestat_get` |
| 30, `wasi_readlink` | `path_readlink` |
| 31, `wasi_entries` | `fd_readdir` |
| 32, `wasi_desk` | None. It keeps bytes as `host_scratch` does, at other addresses |

Each one is an import from `wasm` and one call. [wasi_files.lyr](wasi_files.lyr) has a row for
each that says how the inputs become those of the function, and which words the program gets
behind the error. A range is checked as for every other import. `fd_read` and `fd_write` take
a list of ranges, which has one entry at address 24. Answers of up to eight bytes go to
address 16 and the 64 bytes on a file to address 64, all in the room of the frames.

Every other import is as above, so a program that reads its input through `wasi_read` waits
only as long as the host does. For another system than WASI the table is a
`malformed image`.

## What stays the same

A program that halts writes the same as a module, and spends the same units. If
it traps, the module traps with the same output. It has paid for the whole
segment by then, so it may have spent more. If the units do not suffice, both
run out, and the module does not start a segment that it cannot pay. The
[segment generator](../../lyren/compiler/backends/native/linux_segments.lyr) for
Linux charges in the same way.

The image has four properties that the lifter takes for granted, since C0 sees
to them:

- No `bytes` value has an address below 65,536. The frames are there, and the
  module does not write them. An image that computes such an address itself
  reads something else there as a module.
- No `bytes` value has more bytes than the memory. For the index of a word the
  image looks at p + 3, or at p if that wraps. A size close to 2^32 could be above
  such a p, where the sum of 64 bits says no.
- A function reads a slot only after it has written it. The lifter refuses a
  slot that has no value on some way.
- The words on the stack fit. B0 traps above 4,096 of them, over all open
  calls, and the module has no such limit. C0 makes a frame larger for each
  word that waits while the function calls another, so the
  [frames run out first](../../lyren/bootstrap/c0/core/calling-convention.md).

## Answers

| Answer | Meaning |
| --- | --- |
| `malformed image` | The letters in front stand in another order, the number behind `P` is not from 1 to 65536 or has no line feed, the header is wrong, a record is cut off or unknown, or a branch leaves the image |
| `unsupported import N` | The program calls import N of the table of LRPE, for which the lifter has no blocks for [macOS](#on-macos), [Windows](#on-windows) or [WASI](#in-a-command-of-wasi). A worker of LRP5 has the number from 41 on that it has in LRPE. This is the first line |
| `unsupported record N` | C0 does not write record N there, or the lifter does not follow it, such as the 1,025th word of a function on the stack, or the 129th where two ways meet. For N = 0 the first 246 records are not the ones that it knows |
| `unsupported size` | More than 557,056 records, which C0 never writes, or 4,080 functions, or a function with more than 4,000 joins, 4,095 blocks, 16,000 segments or 60,000 values. Also a table of more than 48 imports |

Each of these is the last line, and the tool ends with status 1. No part of a module
stands before it.

## Files

| File | Contents |
| --- | --- |
| [lift_main.lyr](lift_main.lyr) | The tool, and the functions `main` and `alloc` |
| [image.lyr](image.lyr) | Reads an image and checks its records |
| [imports.lyr](imports.lyr) | The request in front of an image, the table in front of a process, and which of these the module needs |
| [bodies.lyr](bodies.lyr), [calls.lyr](calls.lyr) | The blocks of each import, and the words for blocks that no walk finds |
| [starts.lyr](starts.lyr) | The imports that start another program, and the functions for single bytes beside them |
| [reasons.lyr](reasons.lyr) | What the blocks for [macOS](#on-macos) do with a failure |
| [windows.lyr](windows.lyr) | How a program reads and writes on [Windows](#on-windows), and the reasons for a failure |
| [waits.lyr](waits.lyr), [sockets.lyr](sockets.lyr) | The imports that wait, and the one for sockets |
| [wasi_files.lyr](wasi_files.lyr) | The functions of WASI Preview 1 for [files](#files-in-a-command-of-wasi) |
| [workers.lyr](workers.lyr) | Those of [workers](#workers), and the tests in front of the others |
| [runtime.lyr](runtime.lyr) | The 246 records of C0 and what a call of each routine costs |
| [functions.lyr](functions.lyr) | Finds the functions, their inputs and their results |
| [body.lyr](body.lyr) | Walks through a function, once to find joins and segments, and once to write |
| [copies.lyr](copies.lyr) | Finds the functions that only copy, and writes their way without a loop |
| [shapes.lyr](shapes.lyr) | The records of functions that call each other, as texts, for the division of words of 64 bits |
| [reals.lyr](reals.lyr) | The records of the functions on [floating numbers](#floating-numbers), which [write_reals.lyr](write_reals.lyr) wrote |
| [wide.lyr](wide.lyr) | Finds the functions that compute with [words of 64 bits](#words-of-64-bits) and with floating numbers, and writes their instruction |
| [joins.lyr](joins.lyr) | The places where ways meet |
| [values.lyr](values.lyr) | What stands in the slots and on the stack |
| [piece.lyr](piece.lyr) | The first allocation, at the end of the memory |
| [out.lyr](out.lyr) | The instructions of the module, as the walk finds them |
| [codes.lyr](codes.lyr), [names.lyr](names.lyr) | The operations and the names of a module, as numbers and as texts |
| [origins.lyr](origins.lyr) | The declarations of what a module imports |
| [wire.lyr](wire.lyr) | Keeps the bodies of [Wire v2](#wire-v2) until the tables are known |
| [wire_tables.lyr](wire_tables.lyr) | Sorts the names, signatures and constants |
| [wire_sections.lyr](wire_sections.lyr) | Checks that all fits, and writes the sections |
| [refusal.lyr](refusal.lyr) | The answers that give no module |
| [room.lyr](room.lyr) | Where all of this lies in memory |

[Suite 62](../../tests/compiler/coda/lift/README.md) runs programs as images and
as modules.
