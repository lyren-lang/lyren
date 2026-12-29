# Programs of C0 as commands of WASI

[The lifter](README.md) · [Coda graphs](../graph/README.md) · [Components](../component/README.md)

Behind an `I` in front of an image the module imports nothing but the [services of the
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

## Files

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

### Files with WASI 0.3

There a file is a handle, and its bytes go through streams.
[program_wasi3.lyr](../../lyren/generate/program_wasi3.lyr) knows that, and its table is LRPG.
It has four more places behind those of LRPF. The module imports what it calls from
`wasi_filesystem`, and only [`compile_component`](../component/README.md#files-of-wasi-03) knows
that module:

| Import | Function of `wasi_filesystem` |
| --- | --- |
| 6, 9, `wasi3_open` and `wasi3_close` | `descriptor_open_at` and `descriptor_drop` |
| 7, `wasi_read` | `fd_read` of Preview 1 for the standard input, as above |
| 8, `wasi3_print` | None. It is a `send` as `host_write`, and gives the word |
| 21, `wasi3_make_folder` | `descriptor_create_directory_at` |
| 22, `wasi3_folders` | `get_directories` |
| 23 and 24, `wasi3_remove_file` and `wasi3_remove_folder` | `descriptor_unlink_file_at` and `descriptor_remove_directory_at` |
| 25 to 27, `wasi3_rename`, `wasi3_link` and `wasi3_symlink` | `descriptor_rename_at`, `descriptor_link_at` and `descriptor_symlink_at` |
| 28, `wasi3_stat` | `descriptor_stat_at` |
| 29, 31 and 40, `wasi3_entries`, `wasi3_next` and `wasi3_end` | `descriptor_read_directory`, `descriptor_next` and `descriptor_end` |
| 30, `wasi3_readlink` | `descriptor_readlink_at` |
| 32, `wasi3_desk` | None, as `wasi_desk` |
| 38 and 39, `wasi3_read` and `wasi3_write` | `descriptor_read` and `descriptor_write` |
| 41, `wasi3_page` | None. It gives the bytes from address 1,024 to 65,535, where the host leaves what a function gives |

[wasi3_files.lyr](wasi3_files.lyr) has the rows. The program looks into these bytes itself, so
the module needs no blocks for the records of WASI 0.3.
