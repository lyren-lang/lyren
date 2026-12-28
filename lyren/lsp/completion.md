# Completion

In a source of the full dialect `textDocument/completion` offers what the name in front
of the cursor may become. [completion.lyr](completion.lyr) lists the names in scope that
start with the letters already written: the locals from the innermost one on, then the
declarations and imports of the document, then the words of the prelude. A name that
another one hides is not in the list. Take this source, with the cursor at its end:

```text
let counter := (start : u32, step : u32)

let main := | () -> (let count := 1; coun
```

It has no answer, since the parenthesis is open: an answer needs a source that parses, as
those about [a name](README.md#sources-in-the-full-dialect) do. With `)` behind the cursor the list
is `count` and `counter`. A name that introduces something has no list, and neither has
the label or the member of a record.

An answer looks at 1,024 names at most. If there are more, it has `isIncomplete`, so an
editor asks again behind the next letter. An answer that lacks names changes nothing else:
the checker, the formatter and a build do not read it.

`lyr complete [--steps N] LINE COLUMN FILE` prints the same list, with N in place of
1,024. LINE and COLUMN count from 1, as in an error message, and the column is that of
the first byte behind the name:

```console
$ lyr complete 3 42 FILE
count local
counter type
```

A line has a name and what it is: `local`, `function`, `constructor`, `type`, `value`,
`import` or `word`. A note on stderr says if the steps ran out, and the exit status is 0
all the same.
