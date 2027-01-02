# Accesses outside of the memory

[aarch64](README.md#memory-and-streams) · [outside.lyr](outside.lyr) · [faults.lyr](faults.lyr)

In a program that counts no units the code compares no address of a load, a store or an
atomic access. An address has 32 bits, and the instructions take only these from its
register: `ldr w0, [x28, w1, uxtw]`. So an access starts less than 4 GiB behind the start of
the memory. The program reserves all of these addresses and 16 MiB behind them, and only
the memory has access. Such a reserve takes no memory of the machine.

So the processor faults, and the system sends a signal. The [handler](faults.lyr) stands
between the routines and the start of the program. It puts the place of the trap where the
program was, and returns. The program goes on there with its own registers and stack, writes
the output that waits, and ends with status 1.

Another fault keeps its meaning, for example one in a function of C. The handler asks two
questions: whether the instruction stands in front of the handler, where only the functions
and the routines are, and whether the address is less than 4 GiB and 16 MiB behind the start
of the memory, or behind its end where an address has 64 bits. After one no, it gives the
signal its usual action and returns. The instruction faults once more, and the system ends the
program as it would without a handler.

- A `check` of `s < L` needs no code if an access at s behind it leads outside of the memory
  for every s from L on. For four bytes at the distance D that is so if `L + D + 4` is more
  than the size of the memory. [covers.lyr](covers.lyr) gives the sum of s and D 64 bits then,
  and its accesses take all of the register: `ldr w0, [x28, x1]`. D is less than 16 MiB, so
  the address stays in the reserve. The access has to stand in the same block, and only an
  access, a check or another literal may stand between, which nobody else sees run. The
  [lifter](../../lift/README.md) puts the array of a program of the full dialect at the end of
  the memory, so there a check of its size is such a check.
- A load whose result nobody reads still has to happen, since only the fault makes its trap.
  It loads into register 31, which keeps nothing.
- A module that counts units still compares. The code can [owe some](debts.lyr) at an access
  and has to pay before the trap, which the handler does not know.
- `copy`, `fill`, `send` and the calls of the system compare their ranges in every module. They
  trap before the first byte changes.
- A `copy` of a known count from 1 to 64 bytes is the exception.
  [few.lyr](few.lyr) reads the whole source before storing the piece with
  the last byte first. If that store succeeds, the target fits. At 33
  through 64 bytes the final vector starts at `n - 16`. The first
  pair covers bytes 0 to 31. If the vector starts past byte 32, a
  second pair covers bytes 32 to 47. Every byte of each pair fits,
  and the final vector starts at or before byte 48. A starting address
  of 2^32 − 1 reaches at most 62 bytes beyond 4 GiB, within the reserve.
- [outside.lyr](outside.lyr) decides this once for a module, and
  [contexts.lyr](../../system/macos/contexts.lyr) knows for each system where it keeps the
  registers of a program that a signal has stopped.
