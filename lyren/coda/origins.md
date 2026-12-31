# Where the code comes from

This is the first step of the [design](coverage.md#from-code-back-to-the-source) for
[chapter 45](../.x/spec/45-inspection.md#source-correspondence). With the letter `S` in
front of any other [request](README.md), `coda_finish` writes a list of source ranges
instead of the module. A refusal stays the same.

```bash
printf S | cat - marked tree | next_coda | coda_lower | coda_finish
```

For this source

```lyren
let env.core.num.(u32)

let {pub} pick : u32 -> u32 -> u32 :=
  | a b -> a * (b + 7)
```

the list is

```text
@pick 64 84
0.0 78 83
0.1 73 84
0.end 73 84
```

A function starts with its name in the module and the range of its clause. The lines
behind it have the block and the number of an instruction, as the
[verifier](../../coda/graph/README.md) names them, or `end` for what ends the block. The
two offsets count bytes of the source that `lsp_parse` got, and the second is that of the
first byte behind the range. A literal is no instruction of the module, so it has no line.

`none` says that no source has the place. The compiler made it: a runtime helper, the
wrapper around `main`, or a part of what cuts a [function that
waits](suspension.md#3-the-state-of-a-computation). An instruction that a function needs
for its frame has the range of the clause.

[builder.lyr](builder.lyr) notes the node being lowered with each instruction and each
ending. `coda_lower` passes these notes on only if the request asks for them, and
[origins.lyr](origins.lyr) keeps three bytes for each place. The notes change nothing that
goes into the module. A list of more than 2 MiB of them gives `limit steps`.

## What is missing

- The list has one range for each place. What an inlined function or a
  [lambda](closures.lyr) became does not tell where it was used, and an instance does not
  name its types.
- A pass of [optimize](../../coda/graph/README.md#optimize-a-module) moves and removes
  places, so the list fits only the module as `coda_finish` writes it.
- No lowerer adds the bytes of the code, no list names its build, and `lyr` does not ask
  for one yet.
- The places of variables.
