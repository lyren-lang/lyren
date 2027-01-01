# Derivatives

[replay.lyr](replay.lyr) sends the modules of two tables through the stages of
[coda/grad](../../../../coda/grad/README.md), and the programs of a third one through
`lyr run`. Put the stages beside `lyr` first as that page says, and build all four of `coda_dis`,
`coda_asm`, `verify` and `evaluate` of `//coda/graph` into one directory the same way,
here the one of the release profile. Then

```sh
mkdir -p .work/grad_replay
lyr=$(cat .work/boot-path)
beside=$(dirname "$(readlink "$lyr" || echo "$lyr")")
"$lyr" exec --dialect full tests/compiler/coda/grad/replay.lyr -- \
    "$beside" "$PWD/.work/release/coda+graph" "$PWD/tests/compiler/coda/grad" \
    "$PWD/.work/grad_replay" "$lyr"
```

| Table | Columns | What it holds |
| --- | --- | --- |
| [values.txt](values.txt) | `NAME \| MODULE \| REQUEST \| ANSWER` | The answer of the evaluator for the module with its derivatives. `verify` has to take it first |
| [refused.txt](refused.txt) | `MODULE \| REASON` | What the stage says that refuses the module |
| [programs.txt](programs.txt) | `PROGRAM \| ANSWER` | The last line of `lyr run` for the unit in programs/, also if it refuses |

Four programs are the [examples](../../../../lyren/examples/gradients/README.md). Their
answers are what the programs find, and two of them compare the derivatives themselves.
Every other answer is a whole number worked out on paper, so an export turns the numbers
of its stub into words. `power_at 64 3 4` is the fourth power of 3 with 64 bytes of tape:
81 and 4 × 3³.

The [CLI cases](../../../next/grad/transcript.txt) have what `lyr` refuses without the
filters. No CI job runs the tables here yet.
