# What the calls of a function get

[`answers`](README.md#passes-on-calls) finds the results of functions that are the same number at
every return, and puts this number behind each call. A program of S0 says by a word whether a
call failed, and most of its calls cannot fail. The callers still test the word:

```text
v = call f   ...   switch v [0 → on] fails
```

With a literal in the place of `v`, `fold` drops the test and `dead` the blocks that only a
failure leads to. The function keeps its result, so exports and
[references](references.md#in-the-passes) need no other rule, and each caller is right on its
own. The pass does not ask whether anybody reads the result.

[`unread`](README.md#passes-on-calls) comes right after it in the usual order for a native
program. Nobody tests such a result then, so it leaves the function too, where no export and
no reference needs it.

## The search

[answers.lyr](answers.lyr) goes over the blocks of a function from its entry on, and follows an
edge only if what it knows so far lets the function take it. The inputs of the function can be
anything. It knows literals, the results of calls, the inputs of blocks and what `eq`, `ne` and
`lt_u` say of two numbers. Without these comparisons it finds nearly nothing in the programs
of [Are We Fast Yet](../../.x/bench/awfy/README.md). With `and`, `or` and `xor` it found no
more there.

It also adds, subtracts and multiplies two numbers of 32 bits, if the result fits in them. In a
filter each table starts where another one ends, and such a place is a function without
inputs that adds to the answer of the one before. So the size of a state is known only at the
end of a chain, and with it where the next piece of memory starts.

| Native tool on 2027-01-01 | Bytes before | With sums |
| --- | ---: | ---: |
| `lsp_check` | 1,516,700 | 1,289,829 |
| `coda_lower` | 1,210,366 | 1,129,409 |
| `compile_wasi` | 452,401 | 401,195 |
| `optimize` | 877,260 | 843,661 |
| `lsp_settle` | 754,688 | 737,232 |
| `coda_finish` | 814,024 | 797,012 |
| All 80 tools of a boot | 19,746,749 | 19,274,832 |

Without the sums the length of the chain decided whether the place of a state was a number.
Behind a call [`loads`](imports.md#what-a-pass-may-assume) follows only a few more, and one
constant too many took the number from [`given`](README.md#passes-on-calls) for the whole
module. So 36 new functions of `lsp_check` took 232,564 bytes, and 13 of `coda_finish`
108,656.

At first no function has an answer, and nothing behind a call counts before the function that it
calls has one. So a function that fails only if a call of itself fails never does. An answer can
only go from nothing to a number and from there to anything. A function has another turn if one
that it calls has a new answer. The search is over when none has a turn, and only then its
answers are true.

It can take 8 times the work of the module. If that is not enough, the pass finds nothing. The
programs of Are We Fast Yet take up to 6 times. The functions take their turns from the last to
the first and then back, so a long chain of calls in either order needs few rounds. A function
without results, or with nothing but results that can be anything, takes no turn and costs
nothing.
