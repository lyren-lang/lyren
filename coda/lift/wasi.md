# Programs of C0 as commands of WASI

[The lifter](README.md) · [Coda graphs](../graph/README.md) · [Components](../component/README.md)

Behind an `I` in front of an image the module imports the [services of the
process](../graph/imports.md#services-of-the-process) and nothing of Linux. The [compilers for
WebAssembly](../graph/README.md#compile-a-module) know what the actions of a module are for
WASI. So a program can end, use its three streams, read its arguments and ask for the time
there. The lifter refuses one with any other import, with `unsupported import N`.

| Import | In the module |
| --- | --- |
| 4, `process_exit` | `stop`, as for Linux |
| 7, `host_read` | One `read`. So the program gets a byte or the end, and never waits for a second byte while it has one. [standard_input.lyr](standard_input.lyr) has it |
| 8, `host_write` | `send`, as for Linux |
| 15, `host_monotonic` | A call of `clock_time_get` of Preview 1 for the clock that never goes back, a `check` of the 0, and one division for the seconds and the nanoseconds |
| Those of the arguments | The services, as for Linux |

Preview 1 and Preview 2 take a slice in different ways, and a module has `read` in both. A
stream other than 0 gives -9 for a read.

## Files

Preview 1 opens no path by itself. Its host opens some folders before the start, and every
path begins at one of them. Its errors, its records and its rights are not those of Linux
either. All this is the work of the program: the generator puts
[program_wasi.lyr](../../lyren/generate/program_wasi.lyr) in the place of the imports for
files, and that calls the functions of Preview 1 as they are. The table of such a program is
LRPF. It has the length of LRPC and other names in the places 6 to 9, 20 to 32 and 34.
LRPI adds two places for the environment. The second call writes both the table of
pointers and the strings. The table starts at the first four-byte boundary in
the slice. The call gives the program the address of the slice to turn the pointers
into offsets in its own bytes.

| Import | Function of `wasi_snapshot_preview1` |
| --- | --- |
| 6 to 9, `wasi_open`, `wasi_read`, `wasi_write` and `wasi_close` | `path_open`, `fd_read`, `fd_write` and `fd_close`. After `EAGAIN`, `wasi_write` waits in `poll_oneoff` and writes again |
| 20, `wasi_random` | `random_get` |
| 21, `wasi_make_folder` | `path_create_directory` |
| 22 and 29, `wasi_folder` and `wasi_folder_name` | `fd_prestat_get` and `fd_prestat_dir_name` |
| 23 and 24, `wasi_remove_file` and `wasi_remove_folder` | `path_unlink_file` and `path_remove_directory` |
| 25 to 27, `wasi_rename`, `wasi_link` and `wasi_symlink` | `path_rename`, `path_link` and `path_symlink` |
| 28, `wasi_filestat` (formerly `wasi_stat`) | `path_filestat_get` |
| 30, `wasi_readlink` | `path_readlink` |
| 31, `wasi_entries` | `fd_readdir` |
| 32, `wasi_desk` | None. It keeps bytes as `host_scratch` does, at other addresses |
| 34, `wasi_wait` | `clock_time_get` and, for a future deadline, `poll_oneoff` with one relative timeout |
| 38 and 39, `wasi_env_sizes` and `wasi_env_get` | `environ_sizes_get` and `environ_get` |

At 28 the first six results are the error, kind, size and modification time. The
last two fields take two words each, low first. The ten-result form adds both words
of the device and both of the file number. The generator uses those four words to
refuse a copy onto the same regular file, unless all four are zero. The result count
of the function in an older image still selects the six-result form.

Each host function is an import from `wasm`. [wasi_files.lyr](wasi_files.lyr) has a row for
each that says how the inputs become those of the function, and which words the program gets
behind the error. A range is checked as for every other import. `fd_read` and `fd_write` take
a list of ranges, which has one entry at address 24. Answers of up to eight bytes go to
address 16 and the 64 bytes on a file to address 64. The subscription of `poll_oneoff` stands
at address 128 and its event at 176. All this is in the room of the frames.

`wasi_wait` takes an absolute deadline in seconds and nanoseconds. Read the same
monotonic clock again, even if the program makes no clock call of its own.
Return 0 for a deadline already reached. Otherwise pass the remaining nanoseconds
as a relative timeout. This also works with hosts that read an absolute time as a
delay ([#6970](https://github.com/ubugeeei-prod/lyren/issues/6970)).
The answer is the error of the poll or 0. The [event
loop](../../lyren/generate/turns.md#tasks-that-wait-for-the-host) of a program with files needs
no more, for WASI has every file at once and no descriptor for which a task could wait.

Every other import is as above, so a program that reads its input through `wasi_read` waits
only as long as the host does. For another system than WASI the table is a
`malformed image`.

### Components

A program for a component has the table LRPG, with four more places behind those of LRPF.
LRPK adds a last entry for `wasi_variable` to the component table, with or
without the entries for TCP. The lifter gives this row the logical number
54 and imports `variable` from `wasi_environment` only when used.
See [the component interface](../component/README.md#arguments).
LRPL extends the table with TCP and the environment by one more entry,
`wasi3_resolve` at 55. Only calls that use it add the
[`resolve` import](../component/README.md#connections-of-wasi-03).

Its module leaves the first 12 bytes of the memory to the host, and only
[`compile_component`](../component/README.md) knows what it imports. The generator has two
texts for such a program:

- [program_streams.lyr](../../lyren/generate/program_streams.lyr) is for both versions of
  WASI and has only the three streams. A program that needs another file reaches `host_fork`
  there, which the lifter refuses.
- [program_wasi3.lyr](../../lyren/generate/program_wasi3.lyr) has the files of WASI 0.3, where
  a file is a handle and its bytes go through streams.

`lyr build` takes the second one only for a program that the lifter refuses with the first.
Else each program that writes a line would also have what writes to a file.

| Import | Function |
| --- | --- |
| 7, `wasi_read` | `fd_read` of Preview 1 for the standard input, as above |
| 8, `wasi3_print` | None. It is a `send` as `host_write`, and gives the word |
| 15, `host_monotonic` | `monotonic_clock_now` of [`wasi_clocks`](../component/README.md#time-and-random-bits), and the same division as above |
| 20, `wasi3_random` | `get_random_u64` of `wasi_random`. Its two halves are what the import gives |
| 34, `wasi_wait` | `monotonic_clock_wait_until` of `wasi_clocks`, with the time as nanoseconds. It gives 0 |

### Files with WASI 0.3

The module imports what it calls from
[`wasi_filesystem`](../component/README.md#files-of-wasi-03):

| Import | Function of `wasi_filesystem` |
| --- | --- |
| 6, 9, `wasi3_open` and `wasi3_close` | `descriptor_open_at` and `descriptor_drop` |
| 21, `wasi3_make_folder` | `descriptor_create_directory_at` |
| 22, `wasi3_folders` | `get_directories` |
| 23 and 24, `wasi3_remove_file` and `wasi3_remove_folder` | `descriptor_unlink_file_at` and `descriptor_remove_directory_at` |
| 25 to 27, `wasi3_rename`, `wasi3_link` and `wasi3_symlink` | `descriptor_rename_at`, `descriptor_link_at` and `descriptor_symlink_at` |
| 17, `wasi3_mark` | `descriptor_metadata_hash_at` |
| 28, `wasi3_stat` | `descriptor_stat_at` |
| 29, 31 and 40, `wasi3_entries`, `wasi3_next` and `wasi3_end` | `descriptor_read_directory`, `descriptor_next` and `descriptor_end` |
| 30, `wasi3_readlink` | `descriptor_readlink_at` |
| 32, `wasi3_desk` | None, as `wasi_desk` |
| 38 and 39, `wasi3_read` and `wasi3_write` | `descriptor_read` and `descriptor_write` |
| 41, `wasi3_page` | None. It gives the bytes from address 1,024 to 65,535, where the host leaves what a function gives |

[wasi3_files.lyr](wasi3_files.lyr) has the rows. The program looks into these bytes itself, so
the module needs no blocks for the records of WASI 0.3.

Older component runtimes declare `host_seek` in slot 17. They still bind when
they omit `wasi3_mark`. A call to the old three-word import still fails with
`unsupported import 17`. Only the six-word call supplies the path slice for
`descriptor_metadata_hash_at` in this slot.

### Connections with WASI 0.3

A program with [connections](../../lyren/generate/turns.md#connections-in-a-command-of-wasi)
uses LRPH with eleven more places behind those of LRPG, or LRPJ with one more
for IPv6. The module imports what it
calls from [`wasi_sockets`](../component/README.md#connections-of-wasi-03):

| Import | Function of `wasi_sockets` |
| --- | --- |
| 42 to 45, `wasi3_listen`, `wasi3_call`, `wasi3_called` and `wasi3_accept` | `tcp_listen`, `tcp_connect`, `tcp_connected` and `tcp_accept` |
| 46 and 47, `wasi3_receive` and `wasi3_send` | `tcp_receive` and `tcp_send`, after a check of the range |
| 48, `wasi3_port` | `tcp_port` |
| 49 and 50, `wasi3_await` and `wasi3_forget` | `tcp_wait` and `tcp_forget` |
| 51, `wasi3_events` | `tcp_next`, with the time as nanoseconds as for `wasi_wait`. The seconds 4294967295 are a time that never comes |
| 52, `wasi3_hang_up` | `tcp_close` |
| 53, `wasi3_ipv6` (LRPJ) | `tcp_ipv6` |

These are rows of the same table.
