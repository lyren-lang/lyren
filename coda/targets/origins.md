# The bytes of an instruction

The program made from [x64_linux_origins.files](x64_linux_origins.files) lowers a module as
`x64_linux` does. In front of its answer stand a list and an empty line. The program behind
them has the same bytes as without the list.

```text
@letters 1312-1484
0.0 1312-1481
0.1 1312-1481
0.2 1312-1481
0.end 1481-1484
```

A function has the offsets of its code in the file, the second one behind its last byte. A
line below has the block and the number of an instruction in the module, or `end` for what
ends the block, as in the [list of the passes](../graph/origins.md). A place without offsets
has no code of its own.

| Code | Where it stands |
| --- | --- |
| Several instructions that are written together, such as the three `write` above | Each of them has all of it |
| The frame, the blanks in front of a loop, and the constants and repairs behind a function | In the range of the function, but of no place |
| The start of the program, its ways out and its handlers | In no range |

The blocks of a function stand in the order of their code. If a module takes [several
runs](../machine/README.md#several-runs), each one writes the lines of its functions in front
of its answer. A module that calls functions of C becomes an object file, and a linker
decides where its code goes. So it gives `unsupported import of a list`.

The lowerer tells [trail.lyr](../arch/x64/trail.lyr) what it has written for which cells.
That module does nothing, and [trail.kept.lyr](../arch/x64/trail.kept.lyr) with the same
names keeps the rows of a function until its code is final. Other targets do not say this
yet. The [suite of the target](../../tests/compiler/coda/linux/README.md) compares both
programs and looks up the return of a function in the list.
