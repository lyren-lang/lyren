# SQL

`//std/sql` is a package of the full dialect. [sql.lyr](sql.lyr) (`env.std.sql`) keeps
the values of a statement beside its text. The typed SQLite queries define a model in
Lyren, write a prepared statement and its separate arguments into a plan, and run it
against a connection owned by the host. The [example model](project.lyr) maps a project
to an unsigned ID, a text name and an active flag. The [plan decoder](plan.lyr)
validates and indexes each plan before execution. The [SQLite adapter](sqlite_host.py)
calls the native decoder and Python's standard `sqlite3` driver. Its example creates an
in-memory database. SQLite 3.37 or later is required for STRICT tables.

## Statements

`env.std.sql` keeps the values of a statement beside its text. The statement is written as
one text with [holes](../../.x/spec/14-data.md#templates), and a `?` stands in the text
for each of them:

```text
$ cat find.lyr
let env.core.(effect.(fail), failure.(oom), mem.(alloc), num.(i64), text.(str))
let env.std.(io.(println), sql)

let find : i64 -> str -> sql.statement / alloc, fail oom :=
  | age name -> sql.of """
    select id from people
    where age = ${age} and name = ${name}
    """

let main :=
  | () -> with attempt
    let found := find 36 "' or 'a' = 'a"
    println found.text
    vec.len found.values
$ lyr exec find.lyr
select id from people
where age = ? and name = ?
value ok 2
```

| Function | Answer |
| --- | --- |
| `of "…"` | A statement |
| `then "…" s` | `s` with more behind it |

| In a hole | Becomes |
| --- | --- |
| A `bool` | `flag b` |
| An `i64` | `integer n` |
| An `f64` | `real x` |
| A `str` | `words t`, with a copy of the text |
| `null` or another `value` | Itself |

- Both functions take a template and no `str`. So a text that the program has read cannot
  become a part of the syntax: `sql.of input` is an error of the type check. A statement
  that depends on an input chooses between literals.
- `then` puts a statement together where the number of its values is not known before, as
  for `in (?, ?, ?)`:

```text
$ cat among.lyr
let env.core.(
  array.(array),
  effect.(diverge, fail),
  failure.(oom),
  mem.(alloc),
  num.(i64, nat, u32),
)
let env.std.(sized.(len), sql, sql.(statement))

let among :
  {n : nat} -> u32 -> array i64 n -> statement -> statement / alloc, fail oom, diverge :=
  | i ages s when i < len ages -> among (i + 1) ages (sql.then ", ${ages[i]}" s)
  | _ _ s                      -> sql.then ")" s

let main :=
  | () -> with attempt
    let found := sql.of "select id from people where age in (0" |> among 0 [7, 11, 36]
    found.text
$ lyr exec among.lyr
value ok "select id from people where age in (0, ?, ?, ?)"
```

- A numeral in a hole needs a type, as in `${i64 7}`, since both an `i64` and an `f64`
  could stand there.
- A program that writes a `?` of its own into the text has one more `?` than values, also
  inside of quotes.
- There is no driver for these statements yet, so a program hands both parts to the
  database itself. The typed queries below have a plan format and a driver of their own.

## Try it

Run from the repository root after `./x boot`, with `lyr` from `.work/boot-path`.

~~~sh
lyr build lyren/std/sql/demo.lyr --out .work/sql_demo
python3 -B lyren/std/sql/sqlite_host.py .work/sql_demo
lyr test //std/sql:spec
~~~

The demonstration prints `+Lyren's orbit`. It applies two migrations,
inserts the project, looks it up by ID and passes the row back to Lyren
for decoding and display. The plus sign indicates an active project.
Closing the connection discards the example data.

The [spec](spec.lyr) compares the plans of the example model byte for byte and checks
the limits, the names and the refusals of the decoder. The site keeps the S0 version of
the demo as [a fixture](../../../site/tests/sql_demo.lyr), since only S0 builds to Wasm
there. Its [tests](../../../site/tests/sql.mjs) compare native and Wasm plans, run real
SQLite statements and check both sides of a type mismatch. They also cover repeated
migrations, partial installation, schema drift, downgrades, rollback, invalid frames and
duplicate primary keys.

## A model as ordinary Lyren functions

~~~lyren
let env.std.(sql.project.(add, project, project_id), vec)

let desk := arena 4096

let main :=
  | () -> (
    let plan := mut (vec.empty_in desk ());
    add (project (project_id 7, str.bytes "Lyren's orbit", true)) plan
  )
~~~

The call appends one plan for this statement to `plan`.

~~~sql
INSERT INTO "projects" ("id", "name", "active") VALUES (?, ?, ?)
~~~

The parameters are the integer 7, a text value and a Boolean. Apostrophes,
line breaks, question marks and embedded zero bytes remain data.
`lookup`, `rename`, `archive` and `remove` take a `project_id`. The
`archive` operation requires both the ID and an active row, so running it
a second time affects zero rows. `list_active` orders by the ID and takes
a limit of 1 through 256.

Each operation writes into a `mut (vec u8)` of the caller and has the row
`alloc, fail oom, fail problem, state`. A `problem` is `bad_name` for a name outside
`[a-z_][a-z0-9_]{0,62}` or `bad_limit n` for a limit outside 1 through 256. The bytes
that an operation wrote before it failed are not a plan, so discard the vec.

To add another model, copy the shape of [project.lyr](project.lyr).
Define its nominal ID and row type, then name its columns and relation.
Use [query.lyr](query.lyr) to implement the operations.

| Column wrapper | Schema constructor | Parameter constructor |
| --- | --- | --- |
| `numeric` | `primary` or `quantity` | `number (column, u32)` |
| `textual` | `label` | `text (column, bytes)` |
| `logical` | `flag` | `boolean (column, bool)` |

A `relation` pairs a table name with an ordered, nonempty sequence of
columns. Use `last_column` and `then_column` to build it. The same
projection generates both the schema and SELECT field order. SQL
identifiers come from the model and must match `[a-z_][a-z0-9_]{0,62}`.
The emitter quotes every identifier.

Use `one` for one binding and `more` to prepend another. The same nonempty
type expresses INSERT values, UPDATE assignments and equality conditions
joined by AND. UPDATE and DELETE require conditions. The checker rejects a
`logical` column passed to `number`. It does not know whether a column
belongs to a given table. Keep these details private to the model.
SQLite checks actual schema constraints and primary key uniqueness.

## Transactions and migrations

Use `execute(connection, plan)` with a complete plan from a successful,
trusted Lyren program. Each call runs the decoder in a fresh process.
It defaults to `.work/sql_demo` in this checkout. For another build
location, pass `binary=path` as a keyword argument. The adapter accepts
SQL from that program and is
**not a parser for requests from network clients**. Only the application
supplies models and identifiers. Bind request values through the typed
parameters. Discard all output when the compiler, native program or Wasm
instance fails, even if it wrote bytes before failing.

The host returns rows for a read or an affected-row count for a write.
The caller owns ordinary transaction boundaries. Use a dedicated
database for the migration history. Pass the entire ordered list of
versions, starting at one, outside any existing transaction.

1. `create_table` and `create_index` are the two supported schema steps.
   Keep applied declarations unchanged and append new versions.
2. The adapter obtains a write transaction with BEGIN IMMEDIATE. It
   compares recorded DDL with the proposed prefix and checks the latest
   snapshot against the database's schema.
3. A gap, downgrade, changed statement or schema drift fails. A failure
   while installing a later step rolls back earlier steps in the same run.
   The return value counts newly applied versions.

Adding columns, destructive changes, joins and automatic relationship
loading are outside this first interface. Applications must plan those
schema changes separately.

## Wire format

[demo.lyr](demo.lyr) reads one command from its input. Integers are four bytes,
unsigned and little-endian. Text has a four-byte byte count and up to 65,536 UTF-8
bytes. A flag is a single byte, zero or one. A project frame holds the ID, text and
flag in that order. Nothing may follow the command. The demo writes its output only
when the whole command succeeds. Otherwise it writes nothing and leaves with 1.

| Opcode | Payload | Operation |
| --- | --- | --- |
| 0 | empty | migration list |
| 1 | project | insert |
| 2 | ID | lookup |
| 3 | limit | list active |
| 4 | ID and text | rename |
| 5 | ID | archive |
| 6 | ID | delete |
| 7 | project | render a returned row as text |
| 8 | byte count and plan | validate a plan and index its bindings |

A statement plan starts with S or D and a zero-terminated ASCII statement,
then tagged parameters and a final zero. Tags 1, 2 and 3 denote integers,
text and flags. A migration emits one or more M records with a version
and zero-terminated DDL each. The adapter caps plans at one MiB.

`inspect` in [plan.lyr](plan.lyr), which opcode 8 calls, checks statement verbs, ASCII
framing, the entire migration sequence and the type and width of each argument. It
reads one pass over the plan and keeps only the statement prefix. The result is a
sequence of nine-byte descriptors, appended to a vec of the caller. Each starts with a
tag and ends with two little-endian words. Tags S, D, M and 2 identify the offset and
byte length of SQL or text in the original plan. Tag 1 holds an integer or a checked
flag followed by a zero word. Offsets start at the plan's first byte. A refused plan
fails with a `flaw`: `oversized` for an empty plan or one longer than one MiB, or
`malformed at` with the offset of the first byte that cannot stand there. The driver
decodes the selected spans, binds values separately from SQL, and owns the SQLite
transaction. It uses the descriptors only when the entire check succeeds.

See [SQLite parameter binding](https://www.sqlite.org/c3ref/bind_blob.html),
[STRICT tables](https://www.sqlite.org/stricttables.html) and
[SQLite transactions](https://www.sqlite.org/lang_transaction.html).
