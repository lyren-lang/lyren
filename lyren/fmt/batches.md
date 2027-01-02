# Formatting files in batches

[The formatter](README.md) groups files to share a filter process. It preserves
argument order when reporting changes and stops writing at the first failure.

Several files are laid out at the same time, one group of 16 for each
processor, but the paths come in the order of the arguments. `--write` changes
the files after the last of them is laid out. The first file that cannot be read
or that a filter gives up on ends the command with status 1. The files before it
are done, and none behind it changes.

Sources in one folder share a run of their dialect's filter, up to 64 KiB in
all. Markdown, configurations, files with byte 255 and S0 files over 65,535
bytes go alone, as do files with `--blocks`. If a run stops, each file gets its
own run to find the first error and keep the layouts before it. The driver also
retries files individually if a filter echoes the entire request. An older S0
filter can preserve it as malformed input, including the batch header and
widths that must never reach the files.

Each command runs a filter installed beside `lyr`. The
[workspace builder](../../.x/workspace.lyr) lists `fmt` with the shared
filters and builds `fmt_next` beside the editor's Lyren filters.
[The formatter tests](../../tests/compiler/fmt/) run both through `lyr`.
