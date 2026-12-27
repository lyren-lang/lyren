# Features of the processor

A **feature** is a group of instructions that only some processors of a kind have. A module
can ask for one while it runs and choose between two functions. This is
[chapter 4 of the proposal](../.x/spec/vectors.md#4-processor-features), as far as it is there.

| Form | Meaning |
| --- | --- |
| `["feature","x86_64.avx2"]` | An `i32`: 1 if the processor has it and the system keeps its registers, else 0. It is no action, and the answer never changes during a run |
| `"needs":["x86_64.avx2"]` in a function, behind its `name` | Only a processor with these features runs this function. The lowerer may use their instructions there |

`"x86_64.avx2"` is the only name so far, and any other one is `P8`. So is an empty list and a
name that stands twice.

## Guarded functions

A function that needs a feature is guarded. A `call`, `tail`, `ref` or `thread` names it only
where the feature is known:

- in a function that needs it, too, or
- behind the edge for 1 of a `switch` on the `feature`, if no other edge leads to that block.
  The last edge counts as the one for 1 if there is one for 0 and none for 1.

What a block knows holds in all blocks that it [dominates](README.md#values). Anything else is
`G14@FUNCTION.BLOCK.INSTRUCTION`, and `G14@exports.NAME` is an export that needs something.
[guards.lyr](guards.lyr) looks at a function only if it names a guarded one.

```json
{"version":1,"exports":["sum"],"functions":[
  {"name":"wide","needs":["x86_64.avx2"],"results":["i32"],"blocks":[{"args":["i32"],"body":[],"end":["return",0]}]},
  {"name":"plain","results":["i32"],"blocks":[{"args":["i32"],"body":[],"end":["return",0]}]},
  {"name":"sum","results":["i32"],"blocks":[
    {"args":["i32"],"body":[["feature","x86_64.avx2"]],"end":["switch",1,[[1,1]],[2]]},
    {"args":[],"body":[],"end":["tail","wide",0]},
    {"args":[],"body":[],"end":["tail","plain",0]}
  ]}
]}
```

No operation of Coda belongs to a feature. So `needs` says which processor may run a function
and never what it computes. The interpreter runs `wide` like any other function, and a tool
that has no use for a feature can drop the field.

## Who answers

| Tool | Answer |
| --- | --- |
| The interpreter | 0. With `+x86_64.avx2` behind the fuel of its [request](README.md#run-a-module) it is 1 |
| `x64_linux` and the lowerer for a linker | They ask the processor [when the program starts](../arch/x64/README.md#avx2) |
| All other lowerers, and the tools for WebAssembly | 0. [features.lyr](features.lyr) turns each `feature` into a literal behind the verifier and forgets the needs |
| The pass `bare` | 0, before the other passes. What only the edge for 1 reached is gone then |

A producer for one of the others writes `bare` in the place of `all` in its
[request to `optimize`](README.md#optimize-a-module), so that the program does not carry the
code for a processor that it never meets.

## In the passes

- `inline` and `embed` write a function only into one that needs at least the same.
- `embed` lets a function with needs [weigh eight times as much](embed.md). Its caller chose it for its
  speed, and each call would take its vectors out of their registers.
- A `feature` in a function that needs it is the literal 1.
- `share` keeps one `feature` of several, as of any operation without an action.
- No pass moves a `ref` out of its block or turns a call through a reference into one by name.

## What is not there

- Other features: `fma`, `avx512f`, `ssse3`, those of aarch64. A name in
  [words.lyr](words.lyr) and a test in the start code are what each one takes. A set of them
  has seven bits.
- Features that imply each other, and a target that promises one.
- `feature` in an `ET_REL` library for x86-64. There it is 0.
