# `env.std.region`

64-bit external memory regions backed directly by OS virtual memory (`mmap` / `munmap` /
`mremap` / `madvise`), allowing native programs to allocate and index buffers larger than
the 4 GiB 32-bit flat-heap limit without changing the existing 32-bit flat memory ABI.

## Operations

- `allocate : u64 -> region / alloc, fail oom`
- `free : mut region -> () / state`
- `grow : mut region -> u64 -> () / alloc, fail oom, state`
- `len : ref region -> u64`
- `get8`, `get16`, `get32`, `get64` (bounds-checked, `/ fail bounds`)
- `set8`, `set16`, `set32`, `set64` (bounds-checked, `/ fail bounds, state`)
