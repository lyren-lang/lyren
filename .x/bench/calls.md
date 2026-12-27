# What fewer calls bring

Measurements of programs and tools whose functions go to the places that call them, by the
[passes on calls](../../coda/graph/README.md#passes-on-calls).

## Functions with a single call · 2026-12-28

The machine is the one of [the other measurements](optimizer.md). The compiler before is
the one of `81e4bac9` for the programs and of `3a15613a` for the tools. A function that a program calls in one place needs no code of its own.
`embed` writes it there if it [weighs at most 40](../../coda/graph/embed.md) and has no loop,
and `move` took a tail call only. So 58 of the 110 functions of the
[physics engine in space](../../lyren/examples/realworld/physics/README.md) had a single call.
Now [`move`](../../coda/graph/tails.md#the-place-of-the-only-call) takes both calls, and one
more `uncalled` ends the order for `all`. The programs are the 29 of the
[last measurement](optimizer.md#values-on-the-stack-of-webassembly--2026-12-27), and their
times the shortest of 5 runs in turn:

| What | Bytes | Time |
| --- | ---: | ---: |
| The programs on x86-64 | 0.963 of before | 0.975 |
| The programs as WebAssembly in Node.js 22.24 | 0.962 | 0.971 |
| `next_generate`, `next_coda` and `lsp_check` | 0.972, 0.922, 0.973 | 0.979, 0.984, 0.982 |
| All tools of the workspace | 0.972 | |

These programs changed the most:

| Program | x86-64 before (ms) | After | WebAssembly before (ms) | After |
| --- | ---: | ---: | ---: | ---: |
| `sieve` | 79.5 | 66.0 | 111.1 | 114.3 |
| `cd` | 214.0 | 189.6 | 326.7 | 284.2 |
| `bounce` | 122.0 | 108.0 | 160.9 | 148.0 |
| `havlak` | 153.1 | 140.9 | 252.5 | 227.5 |
| `digits` | 428.4 | 443.3 | 434.8 | 451.4 |

`digits` takes 3.5 percent longer in each run, and nobody knows yet why. The same program
can take up to 5 percent longer in another run of this table, so smaller changes say nothing.

Without the call a value stays in its register, and the passes behind `move` see where an
argument comes from. In one test a failure turns out to be impossible that way, and its
message goes too.

`optimize` pays for that with its own time. It takes 5 to 8 percent longer for the largest
tools, since the functions that take others are written once more in each of three rounds.
