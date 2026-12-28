# Real workspace scale probe

[workspace.lyr](workspace.lyr) emits a deterministic portable ASCII cpio
archive on stdout. It accepts one decimal member count from 10 through
1000 with LF and EOF. Intermediate sizes support bisection. Leading zeros,
extra bytes and out-of-range counts trap before any archive bytes are sent.

Each package has its own configuration and one source. The application
depends on left and right, which both import the same function from
shared. The remaining N − 4 libraries (a00 through j95 at 1000) are
unrelated. A hundred of them form a group: the package `a` lists a00 to a99
and holds them in its directory, and the root lists only the groups and the
first four packages. The CLI evaluates every configuration, but only four
source files are in the build plan. This exercises workspace discovery,
planning and reuse of one output. The [synthetic DAG](scale.md) measures a
different workload.

## Reproduce on macOS

Start at the repository root in zsh with a packed lyr on PATH. Use a fresh
temporary directory for each size. Apple's tar reads cpio and creates the
member directories. Keep the archive and checksums outside the workspace.

```
lyr check .x/bench/workspace.lyr
lyr lint .x/bench/workspace.lyr
n=10
d=$(mktemp -d)
mkdir "$d/tree"
printf '%s\n' "$n" | lyr exec .x/bench/workspace.lyr > "$d/input.cpio"
printf '%s\n' "$n" | lyr exec .x/bench/workspace.lyr | cmp - "$d/input.cpio"
/usr/bin/tar -xf "$d/input.cpio" -C "$d/tree"
cd "$d/tree"
find . -name .config.lyr | wc -l
find . -type f | wc -l
du -sk .
TIMEFMT='%*E real %M peak'
time lyr build //app:main
```

With G groups expect N + G + 1 configurations and 2N + G + 1 files, which
is 1,011 and 2,011 for N = 1000. Repeat with 100 and 1000. If a cold build
fails, record its exit status and diagnostic before continuing with the
next size. For a successful cold build, expect `Built`, then `Reused` on the
next build and the single byte `A` on stdout from the untimed test. A cold
build evaluates one program for each configuration.

```
du -sk .work
wc -c .work/dev/app/*
time lyr build //app:main
lyr test //app:main
shasum -a 256 .work/dev/app/* > ../cold
```

Change only a00. Expect `Reused` and both checksums unchanged.

```
printf 'let leaf :=\n  | (n : u32) : u32 -> n + 1\n' > a/a00/lib.lyr
time lyr build //app:main
shasum -a 256 -c ../cold
```

Change only shared. Expect `Built` and `C` because both calls now return
one more. Save the new artifact and key digests.

```
printf 'let base :=\n  | (_ : u32) : u32 -> 33\n' > shared/lib.lyr
time lyr build //app:main
lyr test //app:main
shasum -a 256 .work/dev/app/* > ../edited
```

Introduce a type error in shared. Require exit 1 and E11. Both previous
files should survive unchanged. Restore the good input and expect `Reused`.

```
printf 'let base :=\n  | (_ : u32) : u32 -> true\n' > shared/lib.lyr
time lyr build //app:main
echo $?
shasum -a 256 -c ../edited
printf 'let base :=\n  | (_ : u32) : u32 -> 33\n' > shared/lib.lyr
time lyr build //app:main
```

Try 9, 10, 1000 and 1001 as generator inputs. Only the two middle values
should produce archives. Also try `010`, a missing LF and a second line. Each
must exit nonzero with empty stdout.

## Rebuilds after library edits

The [workspace tests](../../lyren/build/tests/workspace.lyr) run
[writes.lyr](../../lyren/build/tests/writes.lyr) in the bootstrap job. Its
second table follows three [consumers](../../lyren/build/tests/writes/.config.lyr)
of two [libraries](../../lyren/build/tests/packages/shared/). One calls
`answer` directly, one through the facade and one calls only `identity` in
the facade. Both calls to `answer` reach the private helper `increment`.

The test compares each product and its key before and after `lyr test` and
checks the byte the program writes. The [consumer keys](../../lyren/build/body_keys.lyr)
gave these results with the B0 `dev` profile on macOS arm64 and Linux x86-64.

| Edit | Direct | Through facade | Identity only |
| --- | --- | --- | --- |
| None | Reused | Reused | Reused |
| Change `increment` | Changed | Changed | Reused |
| Change `identity` | Reused | Reused | Changed |
| Change the unused private function | Reused | Reused | Reused |
| Restore after a rejected edit | Reused | Reused | Reused |
| Add public `extra` to the facade | Reused | Rebuilt same | Rebuilt same |
| Change its result from 42 to 123 | Reused | Reused | Reused |
| Change its result from 123 to true | Reused | Rebuilt same | Rebuilt same |

`Rebuilt same` means the key changed and the image stayed byte for byte
the same. At `641dc1208` the first three body edits caused five such rebuilds.
Those cells now require reuse. Adding a public name or changing its inferred
type still invalidates both consumers of the facade. An unknown name in an
unused body must give E19 and leave the image and key intact. After restoring
the source all three images must match a clean build. The test also damages
a product and truncates a key to check that the driver repairs both.

### An isolated library edit

The [earlier replay on #19][replay] included a change to `std/text/scan.lyr`.
To isolate the body changes, start with a clean archive of `641dc1208`.
In `lyren/std/text/scan.lyr` replace just the bodies of `past_name`,
`past_snake` and `past_layout` with those from the parent of `c57746132`.
Keep the current declarations, including `{pub}`, and the comment above
`past_name`. Build and test all targets as below, save a copy of `.work/dev`,
restore the file from the archive and run the same commands again. Give
each driver its own empty cache at the start.

| Driver | Changed images | Rebuilt same | Reused |
| --- | ---: | ---: | ---: |
| Whole sources | 16 | 29 | 101 |
| Consumer keys | 16 | 0 | 130 |

All 146 images agreed between drivers both before and after the edit.
All 54 suites passed each time. The 29 additional hits avoided rewriting
2,124,871 bytes of B0 images. With `lyr build //editor:server --profile release`
the optimized Linux executable also changed from a rebuild to a hit. Both
drivers built from `8bd004a5d`, one with the change, produced the same
112,801 bytes.

For B0, three paired runs gave the same rebuild counts. The table shows
median wall seconds (minimum–maximum) for `lyr build --jobs 4` followed by
`lyr test` with all 54 suite labels and `--jobs 4`. Both drivers were built
from `8bd004a5d` on macOS arm64. Alternate which driver runs first. Start
each sequence with the old bodies and an empty cache. For the local edit
append a line with `// Local edit.` to `lyren/lsp/server.lyr`, then restore
the file and rebuild `//editor:server` outside the timing before restoring
the three scan bodies.

| Build and test | Whole sources | Consumer keys |
| --- | ---: | ---: |
| Cold | 9.48 (5.81–11.09) | 6.62 (6.38–33.65) |
| Unchanged | 6.67 (2.76–9.14) | 3.13 (2.76–7.27) |
| Local edit | 3.69 (2.78–10.05) | 3.18 (2.78–6.23) |
| Scan edit | 5.21 (4.11–18.08) | 6.42 (4.56–16.34) |
| Repeat after scan edit | 3.52 (2.49–13.14) | 4.89 (4.78–5.15) |

Host load varied substantially. The last pair overlapped a VM test.
These runs show no reliable speedup. Both medians after the scan edit
increased. A hit after a library edit checks both linked units and leaves
the original stamp intact. The next build repeats that check.

### History replay for [#3326](https://github.com/ubugeeei-prod/lyren/issues/3326)

Of 100 commits, 23 caused at least one rebuild. The 92 binaries and 54
suites stayed in the plan throughout. Of 14,600 requests, 149 rebuilt a
product. The image changed in 144 cases. The other five rewrote a total
of 1,030,460 bytes with identical contents.

| Target | Commits | Bytes per image |
| --- | --- | ---: |
| `//coda/lift:lift` | `9eedd5aaf`, `125303614` | 96,514 |
| `//coda/component:compile_component` | `756502b76`, `a324dda37` | 302,824 |
| `//coda/graph:evaluate` | `66d01f09a` | 231,784 |

All 146 final images and keys matched a clean build. All 54 suites passed
in both runs. A second replay with the driver from `499744f95` and another
with consumer keys based on `8bd004a5d` gave the same counts for every
commit. The five commits above also changed declarations or dependencies.
All 54 suites ran at each revision in this comparison and their output
agreed. The 21 same-image rebuilds on [#19][replay] covered different
commits and targets. Those commits use older source and configuration
syntax, so this sample cannot establish a reduction from 21 to five.

[replay]: https://github.com/ubugeeei-prod/lyren/issues/19#issuecomment-8048457024

To reproduce on macOS arm64, boot `641dc1208` once and use the absolute
path to that `lyr` throughout. In a separate worktree at `139c4b84b`,
populate `.work/dev` with `lyr build --jobs 4` and `lyr test` on all suite
labels from `lyr plan`. Walk the next 100 commits in this order.

```bash
git rev-list --reverse --first-parent 139c4b84b..641dc1208
```

1. Copy the prior `.work/dev` outside the worktree. Switch to the next
   revision with the original cache in place.
2. Run `lyr build --jobs 4`. The original measurement ran `lyr plan` and
   built each suite with `lyr build //PACKAGE:SUITE`, up to four in parallel,
   then ran the suites at the endpoints. For the two-driver comparison,
   run `lyr test` with the 54 suite labels and `--jobs 4` at every revision.
   Keep a separate worktree and cache for each driver.
3. Count existing products whose keys changed. Compare each rebuilt B0
   image with its previous bytes using `cmp`. Count new products separately.
   Compare the final `.work/dev` with a clean build of the last revision.

## Earlier measurements

The results below are history. The command was called `lr` and sources ended
in `.lr` then, and this page writes the new names. The root listed all
members itself, and a small reader parsed each manifest. A configuration is
an evaluated module now, so new cold times cannot be compared with them.

## Native workspace results for #248

The [Darwin package](../../lyren/build/native_darwin.md#workspace-integration)
at [b37d3c3](https://github.com/ubugeeei-prod/lyren/tree/b37d3c3) built
the 1,000-member workspace in 4.418 seconds. Two unchanged builds took
0.692 and 0.695 seconds. The graph contains 1,000 members, but only four
source files contribute to this target.

These are consecutive observations on Darwin 25.6.0 arm64. Each row
times one `lyr build //app:main` with zsh 5.9.2. Cold means a fresh
extraction without `.work`. Filesystem caches were left alone. Generation,
extraction, tests and checksum checks were outside the timed intervals.

| Input | Result | Seconds | Peak RSS (KiB) |
| --- | --- | ---: | ---: |
| Cold | Built | 4.418 | 2688 |
| Unchanged | Reused | 0.692 | 2480 |
| Unchanged again | Reused | 0.695 | 2480 |
| Edit a00 | Reused | 0.715 | 2480 |
| Edit shared | Built | 0.710 | 2544 |
| Type error in shared | Exit 1, E11 | 0.730 | 2448 |
| Restore shared | Reused | 0.695 | 2480 |

Two generator runs produced the same 401,633-byte archive. The 2,001
extracted files occupied 8,032 KiB. After the cold build, `.work` occupied
4,024 KiB including 1,001 cached manifests, a 1,479-byte B0 artifact and
a 16-byte key. The unrelated edit preserved both checksums. Updating the
shared library changed the test output from `A` to `C`. The failed build
preserved the updated artifact and key, and the restored test printed `C`.

## Indexed lookup results for #221

One run per size on Darwin 25.6.0 arm64 with the packed CLI rebuilt
locally. Each cell reports elapsed seconds / peak RSS in KiB from zsh
time. Cold builds used fresh extractions. The next build used the same
tree. Both used the generator's original member names.

The last column isolates the configuration reader. In a separate copy
of the root `.config.lyr`, rename both the binding and path of each
unrelated library in order, from `a00`, `a01`, … to `p000`, `p001`, …
through `p995` at 1000. Leave the other four members unchanged. Run
`lyr check .config.lyr` on that copy. This keeps the shared prefix that
triggered the independent failure at 925.

| Members | Cold build | Unchanged | Config check with longer names |
| ---: | ---: | ---: | ---: |
| 10 | 0.116 / 6672 | 0.036 / 5232 | 0.014 / 4560 |
| 100 | 0.609 / 7120 | 0.219 / 5520 | 0.076 / 4608 |
| 821 | 4.611 / 10176 | 1.860 / 7744 | 0.572 / 4944 |
| 822 | 4.799 / 11136 | 1.700 / 7984 | 0.567 / 4960 |
| 924 | 5.387 / 11280 | 2.059 / 9104 | 0.641 / 4992 |
| 925 | 5.088 / 9456 | 1.877 / 7952 | 0.638 / 5008 |
| 1000 | 5.788 / 11632 | 2.047 / 8240 | 0.691 / 5072 |

Every size produced the same 1479-byte B0 artifact, reported `Reused`
on the second build and printed `A` under test. At 1000 the unrelated
edit reused both files, the shared edit rebuilt and printed `C`, and
the E11 failure preserved the artifact and key. Restoring the shared
source reused both. The 51,269-byte planner replay produced identical
output twice with the original five-billion-instruction budget.

Before the change, the local packed lr229final built 821 members in
29.732 s and exhausted fuel at 822 after 29.546 s. The longer-name check
passed at 924 in 14.395 s and exhausted fuel at 925 after 14.577 s.
These single observations establish pass/fail boundaries for this input.

## Earlier observations with lr208c

One run per case on Darwin 25.6.0 arm64, macOS 26.6.2, zsh 5.9.2,
checkout `86bf2da665e7`. The supplied packed lr208c had SHA-256
`7e136c8f2ddb98480b27bf8884a4cd71a9e0d13a77ce30d365a17c2614ce07b2`.
The generated dev profile uses B0 so the CLI can report a real cache hit.
[Darwin native builds](../../lyren/build/workspace.lyr) always relink.

Each cell gives wall seconds / peak RSS in KiB from zsh time for one
`lyr build //app:main` process. Cold means an absent .work directory.
Filesystem caches were left alone. Generation, extraction, test runs and
checksum checks were outside the timer. Other local probes overlapped
some runs. These are functional observations, too few for speedup claims.

| Members | Cold | Unchanged | Leaf edit | Shared edit | E11 | Restored |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 0.126 / 6576 | 0.088 / 6448 | 0.088 / 6416 | 0.127 / 6656 | 0.116 / 6784 | 0.087 / 5168 |
| 100 | 1.246 / 7072 | 1.207 / 6848 | 1.208 / 6784 | 1.243 / 7040 | 1.235 / 6992 | 1.206 / 6800 |
| 1000 | Fuel, 47.247 / 9904 | — | — | — | — | — |

| Members | Archive bytes | Root bytes | Extracted KiB | .work KiB |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 4643 | 503 | 84 | 8 |
| 100 | 40733 | 3203 | 804 | 8 |
| 1000 | 401633 | 30203 | 8032 | absent |

Allocated storage uses `du -sk` before building and on .work separately.
Each successful build left a 1479-byte main.b0 and a 16-byte key.

### Locating the first limit in lr208c

**821 members built, 822 exhausted fuel.** To reproduce, use those two
values for `n` above. Bisection reused the extracted 1000-member tree
and changed only the root's declared prefix of members. Both roots
matched fresh generator output byte for byte. The existing .work was
retained during bisection, so these are separate from the cold samples.

| Members | Root bytes | Build result | Seconds | Peak KiB |
| ---: | ---: | --- | ---: | ---: |
| 821 | 24833 | Built | 35.839 | 7424 |
| 822 | 24863 | Fuel, exit 1 | 35.832 | 8576 |

This boundary depends on the graph, spellings and packed tools. In a
preliminary variant with leaves named p000, p001 and so on, even
`lyr check .config.lyr` exhausted fuel at 925 members and passed at 924.
The shorter names keep the root readable at all three requested sizes.

At 1000, the native Darwin build of the configuration reader accepted
the root and all 1000 package manifests. The native checker accepted
each of the 996 unrelated libraries and the four reachable sources
concatenated in dependency order. These checks were separate from the
timed packed CLI builds.

The 1000-member cold build exited 1 with `lyr: Fuel` before producing an
artifact. Replaying the 51,269-byte input through
[plan.lyr](../../lyren/build/plan.lyr) alone reproduced Fuel. That historical driver
allowed 5 billion instructions per invocation. The request fits the
limit that the planner had then, 65,534 bytes.
At 10 members the records also matched `lyr pkg list` byte for byte.

## A boot after an edit

Measured on 2026-12-28 on a virtual machine with four processors and Linux 6.18. Each
number is the median of three boots in seconds, each after one more edit, and the boots of
both revisions took turns. The edit is a line that no tool needs, so what a boot makes
again comes from the edit alone.

| Edit | `de15af2b5` | The next one, with [smaller parts](../../lyren/bootstrap/b0/native/README.md#reuse) |
| --- | ---: | ---: |
| None | 0.5 | 0.5 |
| One tool, in `lyren/lint/lint.lyr` | 1.9 | 1.9 |
| The checker of the full dialect, in `lyren/elaborate/scope.lyr` | 9.6 | 3.4 |
| The limits of the tools, in `.x/tool_sizes.lyr` | 11.7 | 1.9 |
| Coda, in `coda/graph/fold.lyr` | 8.8 | 6.6 |
| The packer, in `.x/reuse.lyr` | 11.6 | 9.5 |
| `LYREN_BOOT_REBUILD=1` | 12.0 | 11.8 |

In a boot after an edit of one tool the texts of the units took a third of the time, though
only one of them was new, and so did the programs that call the system. Now an install says
which files each text comes from, and a boot joins only the texts that an edit touches. On
Linux it also keeps the programs that call the system. It joins its first units side by side
and reads the digests of one install, not of two. The machine was slower in this second
comparison, so both revisions ran again. The last two rows are the median of two boots.

| Edit | Smaller parts | The next one, with the texts that hold |
| --- | ---: | ---: |
| None | 0.5 | 0.3 |
| One tool, in `lyren/lint/lint.lyr` | 2.3 | 0.8 |
| A module of ten units, `lyren/std/text/ascii/ascii.lyr` | 3.0 | 1.6 |
| The checker of the full dialect, in `lyren/elaborate/scope.lyr` | 4.0 | 3.0 |
| The limits of the tools, in `.x/tool_sizes.lyr` | 2.2 | 0.8 |
| Coda, in `coda/graph/fold.lyr` | 7.3 | 6.6 |
| The packer, in `.x/reuse.lyr` | 10.6 | 10.2 |
| `LYREN_BOOT_REBUILD=1` | 13.4 | 13.0 |

In the 58 commits up to `530c9c714` that touch these sources, `next_module` had another
text in 4, `optimize` in 5, and the packer had one in 6 only because a limit was new.

The next revision makes Coda and the tools in
[one queue](../../lyren/bootstrap/b0/native/README.md#coda-in-a-boot). A tool no longer
waits for the last Coda, the packer makes Coda with programs that an install keeps, and
what `lift` writes for a tool stays in the install. The machine has four processors. The
last three rows are the median of two boots.

| Edit | With the texts that hold | The next one, with one queue |
| --- | ---: | ---: |
| None | 0.4 | 0.2 |
| One tool, in `lyren/lint/lint.lyr` | 0.9 | 0.8 |
| The checker of the full dialect, in `lyren/elaborate/scope.lyr` | 3.2 | 2.7 |
| The limits of the tools, in `.x/tool_sizes.lyr` | 0.9 | 0.8 |
| Coda, in `coda/graph/fold.lyr` | 6.0 | 1.1 |
| What Coda inlines, in `coda/graph/inline.lyr` | 9.8 | 5.5 |
| The code that Coda writes, in `coda/arch/x64/distances.lyr` | 10.7 | 6.4 |
| A module of ten units, `lyren/std/text/ascii/ascii.lyr` | 1.8 | 1.6 |
| The packer, in `.x/reuse.lyr` | 10.8 | 7.6 |
| `LYREN_BOOT_REBUILD=1` | 13.2 | 11.2 |

The edits of `inline.lyr` and `distances.lyr` change a limit, so each tool that Coda makes
is new. After the first one the modules from `lift` stay. After the second one Coda has to
go through its slow programs again. An install is larger now, about 55 MiB instead of 41.

The next revision looks at the filters for the full dialect. After an edit of one of them
each text with such a module waited for all of them, and each tool with an edit for Coda.
Now a boot lowers a module once for all texts and compares it, and workers with nothing to
do begin with [the tools that have an edit](../../lyren/bootstrap/b0/native/README.md#tools-that-come-early).
It also reads its sources and the digests of the current install while the first units come
together. The last five rows are the mean of two boots.

| Edit | With one queue | The next one, with tools that come early |
| --- | ---: | ---: |
| None | 0.4 | 0.1 |
| One tool, in `lyren/lint/lint.lyr` | 1.0 | 0.6 |
| A filter for the full dialect, in `lyren/elaborate/scope.lyr` | 2.8 | 1.7 |
| Only `lsp_check`, in `lyren/elaborate/unify.lyr` | 2.5 | 1.7 |
| The limits of the tools, in `.x/tool_sizes.lyr` | 0.9 | 0.6 |
| Coda, in `coda/graph/fold.lyr` | 1.4 | 1.0 |
| A module of ten units, `lyren/std/text/ascii/ascii.lyr` | 1.8 | 1.2 |
| What Coda inlines, in `coda/graph/inline.lyr` | 6.1 | 6.0 |
| The code that Coda writes, in `coda/arch/x64/distances.lyr` | 6.7 | 6.5 |
| The packer, in `.x/reuse.lyr` | 7.5 | 6.7 |
| `LYREN_BOOT_REBUILD=1` | 11.3 | 11.3 |

After the edits of `inline.lyr` and `distances.lyr` every tool is new, so nothing can come
early. A clean boot has no install to begin with.

The next revision lets several processes [share the passes](../../coda/graph/crew.md) of a
tool that comes early, and the packer compares and links files without a program for each.
The numbers are the median of five boots, for the last four rows of three to five.

| Edit | With tools that come early | The next one, with shared passes |
| --- | ---: | ---: |
| None | 0.3 | 0.1 |
| One tool, in `lyren/lint/lint.lyr` | 0.7 | 0.5 |
| A filter for the full dialect, in `lyren/elaborate/scope.lyr` | 1.9 | 1.6 |
| Only `lsp_check`, in `lyren/elaborate/unify.lyr` | 1.6 | 1.3 |
| The limits of the tools, in `.x/tool_sizes.lyr` | 0.6 | 0.4 |
| Coda, in `coda/graph/fold.lyr` | 1.0 | 0.8 |
| A module of ten units, `lyren/std/text/ascii/ascii.lyr` | 1.3 | 1.0 |
| What Coda inlines, in `coda/graph/inline.lyr` | 6.1 | 5.7 |
| The code that Coda writes, in `coda/arch/x64/distances.lyr` | 6.2 | 5.7 |
| The packer, in `.x/reuse.lyr` | 7.7 | 7.4 |
| `LYREN_BOOT_REBUILD=1` | 12.2 | 12.1 |

Only the second to fourth row and the one of `ascii.lyr` have an edited tool that can come
early. The others gain mostly from the files.
