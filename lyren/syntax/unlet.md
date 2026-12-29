# Declarations without their let

At column 0 only a `let` ends a declaration, since each token of an expression may stand
on a line of its own there. So in `let one := 1` with `two : u32 := 2` on the next line,
`1 two` was one application. A number takes no inputs, and the parser blamed the `1`,
then the `:` and the `:=`. Behind a selection such as `let env.core.num.(u32)`, which
takes no `:=`, the name `two` was the value that its missing `:=` stood in front of.

[ungrouped.lyr](ungrouped.lyr) reads a name at column 0 that a `:` or a `:=` follows on
its line as the start of a declaration. It adds a `let` of no width in front of the name,
so the declaration above ends there and the parser reads the next one as usual. The
parser then adds an error of no width as the last node of that declaration, and
[the editor](../lsp/README.md#sources-in-the-full-dialect) reports N14 at the name:

```text
$ printf 'Tlet one := 1\ntwo : u32 := 2' | syntax
recovered
(unit (let one 1) (let two (: u32) 2 (error )))
```

- A name inside a group goes on with it, and so does one in the head of a declaration, a
  clause or a match. The head of a declaration ends at its `:=`, or behind the selection
  of an import, which has none. Behind the `let`, its scope or a dot the name of the
  declaration stands, so `let`, `ops`, `.` and `x : t := 1` on lines of their own keep
  their tree.
- The colon has to stand on the line of the name. A line break before every token, as
  the editor contract writes a source, never adds a `let`.
- Any other line at column 0 goes on with the expression above it, as `a` below
  `let x := f` does.
- Only a unit that starts with `let` is a list of declarations. An expression, as
  `x` above `y : t`, keeps the tree it had.

[unlet.txt](../../tests/compiler/syntax/unlet.txt) holds the cases.
