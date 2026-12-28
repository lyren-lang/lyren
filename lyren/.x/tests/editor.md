# Previews in the editor

An `editor` phase says what an editor shows at a place of a case's source. A preview says
`pass` only after a check that passes by `next` and accepts, since the editor shows types
that the [next-dialect checker](README.md#the-next-dialect-checker) found. The preview goes to
`lyr lsp`, the server that an editor starts, so a case and an editor get one answer.

[previews.lyr](../runner/previews.lyr) counts the cases of a shard whose preview passes.
Request `P` with a number writes what an editor sends for that case: it opens the source,
hovers over the text of `at` and asks there for an edit. Request `Q` takes the number, the
length of the replies and the replies. The hover has to show the text of `at`, a colon and the
`preview`, then an empty line and the `message`. The runner compares the complete
hover and action frames, including the URI, UTF-16 ranges and replacement text.
The current examples insert a type after a product component or surround a
separate input or labeled value with parentheses. The [server](../../lsp/README.md#types-that-a-pattern-leaves-out)
offers the edit only after checking it.

With `cases`, `t`, `work` and `shard` of the [recipe](reproduce.md):

```bash
for ((k = 0; ; k++)); do
  printf 'P%d\n' "$k" | cat - "$shard" | "$work/cases" > "$work/session"
  test -s "$work/session" || break
  "$t/lsp" < "$work/session" > "$work/replies"
  printf 'Q%d\n%d\n' "$k" "$(wc -c < "$work/replies")" |
    cat - "$work/replies" "$shard" | "$work/cases"
done
```

A line such as `INF.PAT.009 observed editor y : u32, editor pass` shows each.

## Pending previews

| Case | What the editor does today | What is open |
| --- | --- | --- |
| [INF.PAT.004](inference/patterns/components.lyr) | Shows `x : u8` and how to write it | The message is a step for the reader, to change the signature, and no answer at `x`. After that step the body has an error, and the checker leaves no types for such a unit |
| [INF.APP.016](inference/application/constraints.lyr) | Shows nothing at a call | The preview and the message are those of two later sources, the last one incomplete |
| [EFF.FAIL.021](effects/failure/identity.lyr) | Shows nothing at `with attempt` | The message is a step for the reader, to swap two lines |
