# JSON

[Library modules of the next dialect](README.md)

`env.std.encoding.json` reads a text of
[RFC 8259](https://www.rfc-editor.org/rfc/rfc8259) as a value, finds parts of it and
writes values as such texts.

```text
$ cat read.lyr
let env.std.encoding.json
let env.std.encoding.json.(items, json, members, text, whole)
let env.std.list
let env.std.list.(cons, nil)

let source : str := raw """
  {"id": 7, "tags": ["new", "caf\u00e9"], "sum": 1.50}
  """

let main :=
  | () -> (
    let order := json.parse source;
    log (json.encode order);
    log (told "/tags/1" order);
    log (told "/tags/2" order);
    log (checked "{\"id\": 7,}");
    log (checked "{\"id\": 7, \"id\": 8}");
    let name := ("name", text "Hé \"x\"");
    let list := cons (whole 1, cons (whole 2, nil));
    let more := cons (("sizes", items list), nil);
    log (json.encode (members (cons (name, more))))
  )

let told : str -> ref json -> string / alloc, fail oom :=
  | path x -> match json.find path x with
    | some y -> "${path} is ${json.encode y}"
    | none   -> "${path} is nothing"

let checked : str -> string / alloc, fail oom :=
  | source -> match with (attempt json.problem) (json.parse source) with
    | ok _    -> "fine"
    | err why -> "The order ${json.message why}."
$ lyr exec read.lyr
{\"id\":7,\"tags\":[\"new\",\"café\"],\"sum\":1.5}
/tags/1 is \"café\"
/tags/2 is nothing
The order has a byte that does not belong there at offset 9.
The order has a second value for a name at offset 10.
{\"name\":\"Hé \\\"x\\\"\",\"sizes\":[1,2]}
value ()
```

A value is one of seven kinds, so a `match` over it is complete:

| `json` | JSON |
| --- | --- |
| `null`, `flag b` | `null`, `true` and `false` |
| `whole n` | A number without a fraction and an exponent that an `i64` holds |
| `number x` | Any other number, as the nearest `f64` |
| `text s` | A text |
| `items xs` | An array, with a list of its values |
| `members xs` | An object, with a list of pairs of a name and a value in the order of the text |

| Function | Answer |
| --- | --- |
| `parse source` | The value of a text |
| `encode x` | The text of a value without a blank |
| `indented step x` | The same with a line for each item and each member, and `step` more blanks for each level |
| `member name x` | A loan of the value for a name, or `none` |
| `item n x` | A loan of the value at an index of an array, or `none` |
| `find pointer x` | A loan of what a pointer of [RFC 6901](https://www.rfc-editor.org/rfc/rfc6901) names, or `none` |
| `add step before x page` | Puts the text of a value into a [builder](builder.md), behind so many blanks |
| `quote s page` | Puts a text in quotes into a builder |
| `message` | What a problem is in words |

`parse` fails with a `problem`, which has the offset `at` and what is wrong there:

| `what` | Text |
| --- | --- |
| `unfinished` | It ends before the value does |
| `stray` | A byte stands where the grammar has another one |
| `same_name` | An object has a second value for a name, also if an escape spells it |
| `half_pair` | An escape of UTF-16 has no other half |
| `too_large` | A number past the greatest `f64` |
| `too_deep` | More than 128 arrays and objects lie in one another |

- **Only JSON.** A comment, a comma behind the last item, a mark of UTF-8 in front and a
  second value behind the first are `stray`.
- **Two values for a name.** The RFC leaves open which one counts, and programs that
  take different ones have let strangers past a check. So the text is wrong. `encode`
  writes what the program built, also twice the same name.
- **Numbers.** `9223372036854775807` is a `whole` and keeps each digit, which an `f64`
  would not. `1.0`, `1e2` and `-0` are a `number`. `encode` writes a `number` with the
  [fewest digits](README.md#floating-numbers) that read back as the same `f64`, and with
  a `.0` where none of them shows that it is one, so its kind comes back too. JSON has
  no word for a NaN and for infinite numbers, and `encode` writes `null`.
- **Depth.** The calls of a program [share 64,512 bytes](../../generate/program.md), and
  a text from a stranger should not take them all. About 215 levels would fit if nothing
  else waited. The evaluator reads about 12. A value that a program builds may nest
  deeper, and `encode` then ends with the full stack.
- **Loans.** What `member`, `item` and `find` give lends the value. To keep a part take
  the value apart with a `match`.
- **Pointers.** `/tags/1` leads to the second item of `tags`, `""` to the whole value,
  and `~1` and `~0` in a name stand for `/` and `~`. An index has no `0` in front, and
  `-` finds nothing.

A text without an escape is copied once, in one piece. An object with up to 16 names
compares each one with those before. For more it keeps
[their hashes](encoding/json/names.lyr), so the time grows with the text. If two of
these hashes meet, somebody chose the names for that. Then the names go into a
[tree](tree.md), and n of them take n log n comparisons at most.

```text
parse (encode x) = x, if x has finite numbers, no name twice and at most 128 levels
encode (parse (encode x)) = encode x, with such an x
find "" x = some x
```

The [cases](../../../tests/next/encoding/json/cases.lyr) have each kind of damage with
its place, the [numbers](../../../tests/next/encoding/json/numbers.lyr) agree with Node,
and [find.lyr](../../../tests/next/encoding/json/find.lyr) follows the pointers of the
RFC. [long.lyr](../../../tests/next/encoding/json/long.lyr) has an object of 20,000
names and one whose names all want the same place. The
[transcript](../../../tests/next/encoding/json/transcript.txt) runs them.
