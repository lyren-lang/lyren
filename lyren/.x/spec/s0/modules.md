# Modules and imports

[S0](README.md) · [Grammar](README.md#source)

~~~lyren
let env.core.num.(u32)

let {pub} double : u32 -> u32 :=
  | x -> x + x

let hidden := 1

let env.module := env.lib.arith

let env.core.num.(u32)
let env.s0.io.(write)
let env.lib.arith

let hidden := 5

let main : u32 -> u32 :=
  | _ -> write (arith.double 30 + hidden)
~~~

The program writes A. C0 reads one unit, so files are joined before it
runs. A header `let env.module := env.path` names the module of the
declarations before it and closes it. Another module says where each name
that it uses is from, in one of two ways.

- `let env.path` imports the module. Its name is the last one of the path,
  and `arith.double` is the declaration `double` in it. The name selects types
  and variants too, also in a pattern such as `shapes.line n`.
- `let env.path.(name, ...)` imports the names in the list, which the module
  then writes alone. A comma may follow the last one.

The modules can stand in any order and import from each other. A function
that is used above its declaration needs its written result type there too.
A name with any scope but `{self}` can be imported, and one without a scope
has that scope. C0 knows no packages, so the
[workspace build](../../../build/packages.md) checks that the scope reaches
the module that imports. One module can be imported in both ways.

An import list can have a scope too, as in `let {pub} env.path.(name)`.
Then the module passes the names on, and others import them from its own
path as if it had declared them.

Imports stand at the top of their module, before every declaration. Only
comments and the header for the [memory](README.md#memory) may precede them. No name
of a closed module is in scope without an import, so a module can reuse any
name that it does not import. Importing a type does not bring its variants.
Labels belong to their type and need no import. The last module needs no
header, because no other one can then import from it. Its names are those of
the unit, and the entry is what `main` means there, declared or imported.

An import after a declaration is E10, and so is a malformed header. An unknown path is
E19 at its last name, or at the first name of the list. An unknown name is E19 at the
name, and so is one with the scope `{self}` or one that modules only pass on to each
other. The name of a module that stands alone, with no dot after it, is unknown (E19, or
E13 as a type), since a module is not a value. A [local](shadowing.md) can have
it. A name imported twice is E15, and so is the name of a module. A name both imported
and declared is E15 at the declaration, and a second header for one path is E15 at the
last name of that path. An empty list is E14, as is a reserved word in it or after a
module's dot. A unit without headers is one module. Modules leave no trace in the image,
which is the one that distinct names give.

## The words of the language

A file says at its top where each name comes from, as for any
other module. Four modules declare all words of S0
that are no keywords:

| Module | Words |
| --- | --- |
| [env.core.bool](../../../std/core/bool.lyr) | bool, false, true |
| [env.core.num](../../../std/core/num.lyr) | u32 |
| [env.s0.io](../../../bootstrap/c0/io.lyr) | read, write |
| [env.s0.mem](../../../bootstrap/c0/mem.lyr) | alloc, bytes, get, get4, put, put4, size, slack |

~~~lyren
let env.core.num.(u32)
let env.s0.io.(write)

let main : u32 -> u32 :=
  | _ -> write 65
~~~

The first two also serve the full dialect. The words of `env.s0` exist in S0 alone.
C0 knows what all of them do, so an import changes no byte of the image.

A word that the module does not declare is E19 at the word, and so are a path without
a list, at its last name, and an import with a scope. `lyr` says E26 there, and it
refuses a word that a file imports twice (E15) and an import behind a declaration
(E10). C0 alone takes both, so the sources of S0 can stand one behind the other. None
of the words can get another name yet.

A word that the file does not import is E67 at its first use. The message has the import
to write, with all words of that module that the file uses:

```text
app/run.lyr:4:18  error[E67] Missing import let env.s0.io.(read, write)
  |   | (_ : u32) -> write (read 0)
  |                  ^
  = help: Write this line at the top of the file. A file imports each word that it uses.
```

A name that a declaration gives itself is no word: behind `| (size : u32) ->` or
`let size := 4;` the rest of that declaration can use `size` without an import. A program
for the dependent checker can also declare a function `read` of its own and use it from
there on. Each file counts for itself, also where one unit joins it with others. A raw
text has code in its `{{holes}}` alone. C0 sees the joined unit and still takes a word
without an import.
