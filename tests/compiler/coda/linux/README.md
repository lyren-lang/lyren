# Programs of Coda on Linux

[programs.lyr](programs.lyr) lowers modules to
[programs for Linux](../../../../coda/system/README.md#linux) and starts them. What they
write and how they end has to be what the interpreter says about the same module. There
is one suite for each target.

| Suite | Target | Mistakes | Where CI runs it |
| --- | --- | --- | --- |
| 69 | [x64_linux](x64_linux.lyr) | [Table](x64_linux.wrong.txt) | In the job `native` |
| 74 | [aarch64_linux](aarch64_linux.lyr) | [Table](aarch64_linux.wrong.txt) | In the job `processors`, with QEMU |
| 76 | [riscv64_linux](riscv64_linux.lyr) | [Table](riscv64_linux.wrong.txt) | In the job `processors`, with QEMU |
| 77 | [loongarch64_linux](loongarch64_linux.lyr) | [Table](loongarch64_linux.wrong.txt) | In the job `processors`, with QEMU |
| 78 | [s390x_linux](s390x_linux.lyr) | [Table](s390x_linux.wrong.txt) | In the job `processors`, with QEMU |
| 79 | [ppc64le_linux](ppc64le_linux.lyr) | [Table](ppc64le_linux.wrong.txt) | In the job `processors`, with QEMU |

The file of a target also says what starts a program. For another processor that is
QEMU from the package `qemu-user-static` of Debian or Ubuntu, with the program as its
argument. So nothing has to tell the system about foreign programs.

Each runs these modules:

- The [runs of suite 51](../graph/README.md#runs) that end with a result or a trap,
  as they are and after all passes. [wrap.lyr](../machine/wrap.lyr) gives each
  module a `main`.
- The runs of [sends.txt](../graph/README.md#runs), if the target has `send` and `stop`.
- The [programs of the lifter](../lift/README.md), from C0 over the passes.
- Modules of [grow.lyr](../graph/README.md#generated-modules), 40 of the kind
  `values` and 40 of the kind `crowded`, which has many values in slots.

Every module also goes through the lowerer [in turns](../machine/README.md#programs), which
has to give the same program.

[programs.txt](programs.txt) states what the interpreter does not say: the exit
status and the line on stderr. Its lines end a budget exactly or one unit too
early, fill the stack, and use all pages. Those with the module
[owing](../graph/modules/owing.json) run out of units while the code still
[owes](../../../../coda/arch/x64/README.md#units) some, right before a check, an access or
a tail call that would trap or go on. The module [filled](../graph/modules/filled.json)
fills the buffer of the output more than once, and
[copied](../graph/modules/copied.json) that of the input. The line has `A times 300000`
for a long input or output of one byte. The module [edges](../graph/modules/edges.json)
writes a word and reads its bytes, and divides the smallest numbers by -1. The module
[streaks](../graph/modules/streaks.json) moves [several bytes at
once](../../../../coda/arch/x64/README.md#streaks) until the units end between two of them, and
goes over the ends of both buffers. A module `limit EDIT` comes from
[limits.lyr](../graph/limits.lyr). It is large in one way, and a lowerer has to come to its end
within its own budget. The largest one, `tests_many`, takes several runs and shows whether
the [prices](../../../../coda/machine/README.md#prices) are still high enough. In
`far_across` functions call others that are more than 1 MiB away on riscv64. Another
program writes to a pipe that nobody reads.

Two modules are about the [bound of the stack](../../../../coda/machine/README.md#the-bound-of-the-stack).
[wide](../graph/modules/wide.json) nests as many calls as its room admits, which take more
than 8 MiB, and then one more. [nested](../graph/modules/nested.json) goes round with tail
calls that hold no charge. [unbounded.txt](unbounded.txt) has the requests to both that no
lowerer may make a program of, and the line that says why:

```text
NAME | MODULE | REQUEST | LINE
```

[sends.txt](sends.txt) has the same form as programs.txt. Its programs send bytes to a
stream that does not exist, to stderr and between other output, and end with each kind of
status. Every Linux target runs them. One of them loses its pipe, and the signal has to end
it. A target without `send` and `stop` has to [refuse](../machine/README.md) the module.

The file of a target says whether it `computes` with
[floats](../../../../coda/graph/floats.md). A target that does not has to refuse the programs
of [floatless.txt](floatless.txt). Its lines `NAME | OLD => NEW | MODULE | REQUEST | LINE` change
a program so that it has what the lowerer does not know, and LINE is the answer. No target is without them so far. One
that does runs

- the [runs of floats.txt](../graph/README.md#runs),
- all rows of [floats.json and conversions.json](../graph/README.md#runs), as
  [float_rows.lyr](../graph/float_rows.lyr) writes them into a program, before and after all
  passes. The program compares the results itself, and is started once more for each row that
  has to trap,
- 40 modules of grow.lyr of the kind `real`,
- the lines of [floats.txt](floats.txt) here, in the form of programs.txt, which are about
  rounding, NaNs, the ends of the conversions and units that are missing right before one.

The file also says whether the target knows
[references](../../../../coda/graph/references.md#on-a-processor), in `refers`. One that does
not has to refuse the programs of [referenceless.txt](referenceless.txt). One that does runs the
[runs of references.txt](../graph/README.md#runs) and the lines of
[references.txt](references.txt) here, in the form of programs.txt. In these the units end
around a call through a reference, inputs move over the reference, and the
[room](../../../../coda/graph/README.md#actions) admits as many calls as it can and then one
more. It has to refuse the requests of [unbounded_references.txt](unbounded_references.txt),
whose form is that of unbounded.txt.

`has_vectors` says whether the target has registers for
[vectors](../../../../coda/graph/vectors.md). One without them has to refuse the programs of
[vectorless.txt](vectorless.txt), whose form is that of floatless.txt. One that has them runs

- the [runs of vectors.txt](../graph/README.md#runs), which have each operation in each shape,
- 40 modules of grow.lyr of the kind `lanes`, where vectors, floats and words live side by
  side, also over calls, edges and in slots,
- the lines of [vectors.txt](vectors.txt) here, in the form of programs.txt. They call the
  module [packed_lanes](../graph/modules/packed_lanes.json).

Every target runs [features.txt](../graph/README.md#runs), whose functions
[need AVX2](../../../../coda/graph/features.md) behind a test. `asks` says whether the
programs of a target ask their processor. Then `/proc/cpuinfo` says which way they have to
take, and [features.lyr](features.lyr) gives them more to do:

- [needing.lyr](../graph/needing.lyr) makes two functions of each one in a module, `plain_*` and
  `fast_*`, and only the second one needs AVX2. A new `main` asks once and calls one of both.
  They compute the same, so what a program writes does not depend on the machine of the test.
- 60 modules of grow.lyr of the kind `pairs` go through it, and 20 of each of the kinds `lanes`
  and `real`, before and after all passes.
- The lines of [features.txt](features.txt) here, in the form of programs.txt, call the modules
  [twos](../graph/modules/twos.json) and [packed_lanes](../graph/modules/packed_lanes.json)
  this way.
- `TARGET.features.wrong.txt` has [mistakes](#mistakes) in what only such a function has. A
  processor without AVX2 runs none of that code, so the suite leaves them out there and
  says so.

Where the machine has no AVX2, QEMU can take its place, with `-cpu max` and for the other way
with `-cpu Nehalem`. It has to be a new one: 11.1 is right, but 8.2 reads 32 bytes for a
`vinsertf128` from memory instead of 16. So a load of the last bytes of the memory traps there.

No target starts [threads](../../../../coda/graph/threads.md) yet, so each has to refuse the
programs of [threadless.txt](threadless.txt).

In the same way `shares` says whether the target knows
[atomic forms](../../../../coda/graph/atomics.md#on-a-processor). One that does not has to refuse
the programs of [atomicless.txt](atomicless.txt), which have each of them. One that does runs the
[runs of atomics.txt](../graph/README.md#runs) and the lines of [atomics.txt](atomics.txt) here,
where the units end right before a trap. If it also `binds` imports, it runs
[contended.txt](contended.txt) from the module
[contended](../graph/modules/contended.json), where two processes share the memory and meet
before they begin:

- `count` changes ten words 20000 times in each process, one with each operation and some with
  a loop of `atomic_cas`. It writes a 1 for each word that has the right number at the end.
- `swap` and `trade` take a lock with `atomic_cas` or `xchg`, and count with plain accesses
  behind it.
- `fence_turn` and `wait_turn` do so with the lock of Peterson, which reads and writes only.
  It holds if no load comes before a store in front of it. The first one has a `seq_cst` fence
  for that, and the second one `seq_cst` stores and loads.

A lowerer without `lock`, one with a plain store for `seq_cst` and one without `mfence` all
lose here on x86-64. But a run can also have luck, so the table of mistakes has none of the
three. `wait_turn` is in [contended_stores.txt](contended_stores.txt), and only a target that
`keeps_stores` runs it. QEMU 8.2 on x86-64 puts no barrier between `stlr` and `ldar`, so the
load can come first there, which aarch64 itself does not allow. On a Mac
[coda_native.lyr](../../../../lyren/build/tests/coda_native.lyr) runs the same locks on such a
processor.

Every target has the [actions of flat memory](../../../../coda/graph/README.md#actions). It
runs the [runs of flat.txt and data.txt](../graph/README.md#runs), and the programs of
[flat.txt](flat.txt) here, whose units end right before a `copy`, a `fill` or an access that
would trap. The lines `top_*` run at the end of the largest memory, for which the interpreter has
no room. The system has to promise a program 4 GiB, of which it touches a few pages.

```text
NAME | MODULE | REQUEST | END
```

Every target has the lines of programs.txt with
[start data](../../../../coda/system/README.md#start-data), from the module
[scattered](../graph/modules/scattered.json) and from two of limits.lyr with much of it.

The file of a target says whether it `binds` [imports](../../../../coda/system/README.md#imports).
A target that does runs [imports.txt](imports.txt), whose form is that of flat.txt. The
interpreter cannot run these programs, so each END is worked out by hand from what the
system call has to do. They call the module [system](../graph/modules/system.json), which has
the numbers of x86-64. `call_numbers` lists those of another target. The module
[process](../graph/modules/process.json) calls the
[services of the process](../../../../coda/graph/imports.md#services-of-the-process), with its
own list `process_numbers`, which `contended` takes as well, plus `edit_module` for
target-specific ABI adjustments such as big-endian words and `old_mmap` on s390x. Every program gets three arguments behind its name: an empty one,
`abc` and `é two`. No program sees its memory behind a trap, so `shares` puts memory there that a
second process shares. That one makes the call, and the first one prints twelve bytes from 0 on,
the last byte of the memory and the status of the second one. A target that binds has to
refuse the programs of [unbound.txt](unbound.txt), and every other one that of
[bridgeless.txt](bridgeless.txt). Both have the form of floatless.txt.

## Functions of C

The file of a target also says whether a program with imports of C goes to a linker, in
`links`. Such a target has the runs of [linked.lyr](linked.lyr). On `x64_linux` they take
`/usr/bin/cc`, which compiles [callee.c](../linked/callee.c) and links it with the object
file of the module [symbols](../graph/modules/symbols.json):

- [symbols.txt](symbols.txt) has lines `NAME | REQUEST | END`, where the end can be a
  `signal`. Each END follows from what the C code does. On a Mac
  [coda_native.lyr](../../../../lyren/build/tests/coda_native.lyr) runs the same lines.
- A static program starts 40 times. The system puts the heap somewhere else each time, and it
  may not be in the way of the fixed region.
- `TARGET.symbols.txt` has [mistakes](#mistakes) in lines `NAME | OLD => NEW | REQUEST | END`.
- [symbols_refused.txt](symbols_refused.txt) has imports that no program can call.

On `aarch64_linux`, `riscv64_linux`, `loongarch64_linux`, `ppc64le_linux` and
`s390x_linux`, [linked.lyr](linked.lyr) links with the target's cross-GCC
(`/usr/bin/aarch64-linux-gnu-gcc`, `/usr/bin/riscv64-linux-gnu-gcc`,
`/usr/bin/loongarch64-linux-gnu-gcc`, `/usr/bin/powerpc64le-linux-gnu-gcc`, or
`/usr/bin/s390x-linux-gnu-gcc`) and runs under QEMU when that cross-compiler is
installed, and otherwise validates every emitted ELF64 relocatable object file (headers,
endianness, `e_machine`, `e_flags`, sections, `main` symbol and `st_other`, call
relocations and addends, ELFv2 `.TOC.` relocations on ppc64le, and multi-turn
equivalence). [Suite 64](../machine/README.md#programs) also executes `aarch64_linux`
ELF64 object files on the aarch64 processor model with AAPCS64 8-byte stack slots.

Every other target has to refuse the programs of [linkless.txt](linkless.txt).

## A strange system

An emulator leaves registers alone that a real system
[may change](../../../../coda/arch/README.md#what-the-system-may-change). A program that
relies on one would pass here and fail on a real machine. So the suite makes a second
lowerer, whose programs fill these registers with garbage themselves:

- behind each call of the system, those that Linux may change,
- where the program starts, all but the stack pointer,
- where the handler for a fault starts, all that the system does not promise.

If the target computes with floats, the programs also start with another rounding and lose
subnormal numbers, until they set both themselves. riscv64, loongarch64 and s390x have no
mode for the second, and QEMU ignores the one of ppc64le.

The programs of `programs.txt` have to end the same way with both lowerers. The file of each
target has the three lists. Those for aarch64 have more registers than Linux changes, since
the code does not rely on them either.

## Mistakes

The table of mistakes puts each of them into the second lowerer, and the program has to end in
another way. The first OLD in the joined source becomes NEW, so `|` cannot be part
of it.

```text
NAME | OLD => NEW | MODULE | REQUEST | END
```

A target can have tables of the same form whose changes are no mistakes. The one for riscv64,
[riscv64_linux.reach.txt](riscv64_linux.reach.txt), lets a jump get only 2 or 4 KiB far. So
small programs have [far jumps and islands](../../../../coda/arch/riscv64/README.md#branches)
as well, and must still do the same. In that for aarch64,
[aarch64_linux.reach.txt](aarch64_linux.reach.txt), `adr` reaches no function, so each
[reference](../../../../coda/arch/aarch64/README.md#references) names a jump.

[wrapped.lyr](../wrapped.lyr) has what this suite shares with
[suite 64](../machine/README.md#programs), which runs programs for aarch64 on a model.
The [encoder](../machine/README.md#instructions) has its table in suite 55.
