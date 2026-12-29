# Worker threads

An LRP5 or LRPE program runs scoped workers, each on a thread of the operating system.
These rules hold on macOS and on Linux x86-64.
[One fixture](../../../../tests/compiler/workers/) checks them on both systems.
The four imports are in [thread_process.lyr](thread_process.lyr). The module
[env.std.thread](../../../std/thread/README.md) uses them to run many jobs on a
few workers and hands the results back in order.

```lyren
let env.core.num.(u32)

let start_job : u32 -> u32 :=
  | job -> (
    let handle := host_spawn 0;
    match handle with
      | 0 -> host_finish (run_job job)
      | _ -> handle
  )
```

- `host_spawn 0` returns twice, like `host_fork`. A new thread receives 0
  and a private copy of the caller's B0 memory, both stacks and the
  `host_scratch` slice, taken at the call. Pages that are all zero cost little, since
  the spawn only reads them. So it costs more in a program that has used more memory, or
  that [asks for more](../../../.x/spec/s0/README.md#memory). The thread
  has its own fuel and native stack. The caller receives the lowest free handle
  from 1 to 16. Neither side sees a later write by the other.
- `host_spawn (file + 1)` also gives the descriptor `file` to the worker, which closes
  it at its end, whatever ends it: `host_finish`, a trap, `process_exit` or spent fuel.
  The caller must not close it unless the spawn failed.
- `host_finish result` keeps the bytes for the join and ends the worker with
  status 0. A trap gives status 1, and a worker without fuel writes the
  same line as a process. `process_exit n` ends only the worker.
  A worker has no B0 streams: Read or Write gives status 3 and the
  runtime's I/O message on stderr.
- `host_join (handle, buffer)` waits until the worker has ended, copies at most
  `size buffer` bytes, releases the worker and returns the status and the
  full result length. A joined or unknown handle gives EINVAL and zero
  without waiting. `host_thread 0` returns the low word of the kernel
  thread ID.
- A spawn returns EAGAIN while 16 handles are unjoined, or the error of the
  system if it has no memory or no thread left. Nothing remains of a failed
  spawn.
- A worker gets EPERM for spawn, join, fork, exec, command, wait, dup, pipe,
  memfd and `select_output` and for reads, writes and closes on descriptors 0
  to 2. Its argv is empty. Descriptors are shared by the process, so a worker
  should close only those it opened. `host_lock` locks an open file, so threads
  that use one descriptor share its lock.
- An LRPE program has the calls of LRPD too, and a worker may use them for descriptors of
  its own, but not `host_ring`, which gives EPERM: a place of the rings has one word, too
  short for the copy. To wait for a worker beside other work, give it the writing end of
  a pipe and wait for the other end with `host_poll` or `host_queue`. The join takes no
  time then.
- A file takes the lowest free number, and a worker cannot use 0 to 2. So before
  the program starts, `/dev/null` takes each of the three that is closed. Read
  and Write still fail there, and a program that this one starts finds the
  descriptor closed again. If `/dev/null` is missing too, the program ends with
  status 1 at its start. A caller that closes one of the three itself leaves the
  number to the next file, and its stream uses that file from then on. If a worker
  opens the file, the worker gets EPERM for its reads, writes and closes.
- Halt, a trap, `process_exit`, spent fuel and an I/O error in the caller first
  join every unjoined worker and release its result. The line on stderr about
  fuel or I/O comes before that wait. No worker outlives the image, and none is
  cancelled. Only `host_exec` and `host_command` in the caller and a signal that
  ends the process stop the workers too. A forked child drops the copied handles.

## Shared memory

An LRPE program has 8 MiB that all of its threads share, zero at the start. No
address of B0 leads there. Four numbers of `host_socket` that no system has copy octets in
and out, read a word, and put a word while they return the one before, see
[socket_process.lyr](socket_process.lyr). What a thread wrote before it put a word is there
for each thread that has read this word. A place outside of the memory traps, and in a
program without workers the calls return an error. The linker for Linux maps the memory at
0x50000000 before the program starts, and that for macOS asks for it at the first use or
the first spawn. A forked child has a copy.

Before waiting for outstanding workers the caller publishes its exit status.
A worker can read it with `host_socket (2055, 0, 0, 0, "")` in LRPE. A zero
means the caller is still running or is exiting successfully. A worker
[waiting on a lock](../../../generate/counts.md#a-holder-that-ends) can
end on a nonzero result even if a trap bypassed the caller's cleanup.
The caller still joins every worker. The status is private to the runtime,
outside the 8 MiB available to the program.

## Differences between the systems

The systems differ in the following. Errors keep their numbers, so EAGAIN is 35
on macOS and 11 on Linux, while EPERM, ENOMEM and EINVAL are 1, 12 and 22 on
both. A failed spawn returns ENOMEM or the error of `pthread_create` on macOS,
and the error of `mmap`, `mprotect` or `clone` on Linux. On macOS `host_finish`
copies the result to new memory and traps if there is none. On Linux the result
stays in the memory of the worker until the join. A forked child keeps the
copies of its parent's workers on macOS and unmaps them on Linux.

The caller can close a descriptor, or replace it with `host_dup`, while a worker
waits in a read on it. If the file is a pipe, that read ends with 0 on macOS. On
Linux it goes on with the old file until there is a byte or the end.

The runtime for macOS ignores SIGPIPE, so a write to a pipe without a reader
returns EPIPE. It gives the signal its default action again just before `execve`,
as Rust and Python do, so the signal ends a program that it starts. A program on
Linux inherits from its parent what this signal does, and so does each program
that it starts. By default it ends the process with its workers. If the parent
ignores it, the write returns EPIPE too.

## Programs of Coda

On Linux [lyr build](../../../generate/program.md#through-coda) makes a program with workers
through [Coda](../../../../coda/arch/x64/README.md#workers), which keeps these rules but for the
following. [lifted.lyr](../../../../tests/compiler/workers/lifted.lyr) compares both ways.

- A program counts no fuel, and neither do its workers.
- Each worker takes 5 GB of addresses, but no more memory than before. So a limit from `ulimit -v`
  has to be larger, or a spawn returns ENOMEM.
- The descriptors 0 to 2 are only held for a program that calls `host_spawn`, and not for one
  that just has it in its table.
- The shared memory is there for each program that asks for it, also without a worker. A
  number of `host_socket` outside these calls gives ENOSYS.

## Routines

The routines are in [darwin_threads.lyr](darwin_threads.lyr) for macOS, which
uses POSIX threads, and in [linux_threads.lyr](linux_threads.lyr) for
[Linux](README.md#worker-threads-on-linux-x86-64). Both process linkers take
the calls that a worker may not make from
[process_table.lyr](process_table.lyr).
