# Encodings

How words and bytes are written into other bytes. Each source is a module,
as `env.std.encoding.base64`. Mail and forms have [a package of their
own](mime/README.md).

## Words

[little.lyr](little.lyr) keeps the lowest byte first, as x86-64, Arm64 and
WebAssembly do. [big.lyr](big.lyr) keeps the highest byte first, as network
protocols do. Both have the same functions.

| Function | Answer |
| --- | --- |
| `load region at` | The word in the four bytes from an index on |
| `load_half region at` | The number in two bytes |
| `store region word at`, `store_half region half at` | The index after the bytes that were put |

[leb128.lyr](leb128.lyr) has the numbers of WebAssembly and DWARF, which take
one to five bytes. The [full module](leb/leb.lyr) reads and writes seven bits
per byte, lowest group first. Its readers share a cursor whose group index
can only advance by one, from zero through four. Each of the first four bytes
contributes a `u7`. The fifth contributes a `u4` and must end the number.
Its three unused payload bits are zero for unsigned words and copies of the
sign bit for signed words.

| Function | Answer |
| --- | --- |
| `width word` | How many bytes the unsigned word takes |
| `write_unsigned region word at`, `write_signed region word at` | `some stop` with the next index, or `none` without changing the slice if there is too little room |
| `store region word at`, `store_signed region word at` | The index after the number. A signed word is in two's complement. |
| `load region at`, `load_signed region at` | `number (word := ..., stop := ...)`, `cut` if the region ends first, or `too_large` if no word holds it |

The writers borrow a mutable byte slice and use the shortest form. A signed
word ends once the remaining value fits in seven signed bits (−64 to 63).
For example, 64 needs a second byte of zero to keep its sign. The S0
functions `store` and `store_signed` still trap if the number does not fit.
Run `lyr test //std/encoding:spec --jobs 1` for adjacent writes at an offset,
short slices and all 256 values of the fifth byte. The [suite](leb/guards.lyr)
keeps a sixth byte available so a continuation on the fifth must report
overflow. It also checks that neither writer changes a byte at any cut of
a five-byte word.
The [full module](leb/leb.lyr) compares the S0 readers’ results with
`same_loaded`. In the signed stream `01 bf 7f 02`, starting at byte 1 gives
−65 and stops at byte 3, where the next number is 2. The suite follows
that stop even when the first word has padding. If the next word consists
of four continuation bytes, the result is `cut`. Appending `08` instead
gives `too_large` because the fifth byte does not extend its sign.

## Texts

[base64.lyr](base64.lyr) is RFC 4648. The `standard` form has `+`, `/` and the
filler `=`. The `url` form has `-` and `_` and no filler, so it can stand in
a link. [hex.lyr](hex.lyr) spells each byte as two hexadecimal digits.

| Function | Answer |
| --- | --- |
| `base64.encode form data`, `hex.encode data` | The text |
| `base64.decode form text`, `hex.decode text` | `means data`, or `wrong at` with the index of the first character that does not fit |
| `base64.symbol form number`, `base64.value form code` | One character of six bits, for a program that does not hold its data in one region |
| `hex.put_byte region byte at` | The index after the two digits of the byte, which it writes into a region of the caller |
| `hex.byte_at text at` | `stands byte` for the two digits at an index, or `fails at` with the index of the first character that is no digit |

[The Base64 alphabets](sextets/sextets.lyr) use `u6` for each group of six
bits. The Full encoder returns the character count and a little-endian
word for up to three input bytes. The S0 caller owns the destination,
so no mutable buffer crosses the module boundary alongside a second
slice. It writes four bytes together or just the last two or three
characters of an unpadded URL ending. A character outside the selected alphabet gives `none` before the S0
interface converts the result to `digit` or `other`.

`base64.decode` accepts one text for each region. It refuses a missing or
extra filler, a line break, and bits that the last character has too many.
The Full reader checks the complete suffix before the unused bits of the
last group. For example, standard Base64 rejects `Zh=!` at byte 3 and
`Zh==` at byte 1. The offsets start at zero.

[The full-dialect helpers](../num/words/words.lyr) read two `u4` digits and
return the byte or the offset of the first invalid or missing digit. They
write a `u8` into a mutable slice with `write_digits`, padding with a leading
zero as needed. The S0 interface stops if the byte or the two digits do
not fit.

## Texts inside of other texts

A text that a program puts into a source file, a page or a link needs another
form there. [quote.lyr](quote.lyr) has the quotes and escapes of Lyren sources,
[html.lyr](html.lyr) the entities of HTML and [percent.lyr](percent.lyr) the
`%20` of RFC 3986. The [Full percent helpers](quoted/percent_bytes.lyr)
count destination bytes, write each escape only if all three bytes fit,
and use the shared hexadecimal reader for both cases of a digit.

| Function | Answer |
| --- | --- |
| `quote.encode text` | The text in quotes, on one line of ASCII |
| `quote.into region text at`, `quote.width text` | The same into a region of the caller, and how many bytes that takes |
| `percent.encode text` | The text with all but letters, digits, `-`, `.`, `_` and `~` as `%` and two digits |
| `quote.decode text`, `percent.decode text` | `means data`, or `wrong at` with the index of the first byte that has no meaning there |
| `html.encode text`, `html.encode_value text` | The text for the content of an element, or for an attribute in double quotes |
| `html.entity code` | What stands for one character, such as `&lt;` |

The [full-dialect writer](quoted/quoted.lyr) uses the same spelling to count
and write each byte. Of the 256 possible bytes, 93 stand for themselves,
five take a backslash and a letter or punctuation, and 158 take `\x` and two
lowercase digits. With both quotes that takes 737 bytes. The [suite](texts_spec.lyr)
compares the spelling of [all 256 bytes](quoted/octets.lyr) with a fixed line.
The S0 adapter allocates the result or writes at the given offset and stops
if it runs out of room. Run `lyr test //std/encoding:texts_spec --jobs 1` to
check the entire destination, including guards. The byte reader follows
each spelling at its offset in that row and must reach the closing quote
before any suffix or adjacent text.

The [reader](quoted/quoted.lyr) counts decoded bytes and checks the closing
quote before allocation. It checks both digits of a `\x` escape with the
[numeral reader](../num/words/hex.lyr), which accepts either case. A bad
digit keeps its offset in the input. For example, the `g` in `"\x41\x0g"`
is at byte 8. The adapter uses the same reader to fill the result.

[quote.lyr](quote.lyr) re-exports the reader’s `decoded` type. Match its
constructors to tell a successful `means "no3"` from `wrong 3`. The former is
the three bytes between the quotes in `"no3"`. The latter is the offset of
the trailing `b` in `"a"b`.

## Tables

[csv.lyr](csv.lyr) reads and writes the comma-separated values of RFC 4180.
Spreadsheets and databases export such files. This program prints a column of
one, says where another one is wrong and writes a third:

```lyren
let env.core.num.(u32)
let env.s0.mem.(bytes)
let env.std.encoding.csv
let env.std.io.print
let env.std.text.lines

let orders := "item,count,note\r\ntea,3,\"green, 100 g\"\r\ncups,12,\r\n"

let report : bytes -> u32 :=
  | text -> match csv.parse csv.comma text with
    | csv.wrong (at := at, flaw := flaw) ->
      let lines.place (line := line, ..) := lines.place_of text at
      let _ := print.text "line "
      let _ := print.decimal (line + 1)
      let _ := print.text ": "
      csv.explain flaw |> print.line
    | csv.rows table -> match table with
      | []               -> print.line "no rows"
      | [names, ..items] -> print_notes names items

let print_notes : [bytes] -> [[bytes]] -> u32 :=
  | names items -> match items with
    | [] -> 0
    | [cells, ..rest] ->
      let _ := match csv.under "note" names cells with
        | csv.found note -> print.line note
        | csv.missing    -> 0
      print_notes names rest

let main : u32 -> u32 :=
  | _ ->
    let _ := report orders
    let _ := report "item,count\ntea,3\"\n"
    csv.encode csv.semicolon [["a;b", "3 \""], ["c", ""]] |> print.text
```

```text
green, 100 g

line 2: a quote in a cell without quotes around it
"a;b";"3 """
c;
```

| Function | Answer |
| --- | --- |
| `parse separator text` | `rows table` with a list of cells for each row, or `wrong (at := ..., flaw := ...)`. `explain flaw` says in a few words what is wrong. |
| `next separator text at` | One row with the index after it, `ended` or `fails (at := ..., flaw := ...)`, for a text whose rows have different widths |
| `under name names cells` | `found cell` for the cell below a name, or `missing` |
| `encode separator table` | The text, with quotes only where a cell needs them |

A separator is `comma`, `semicolon`, `tab` or `bar`. A line ends at CR LF or
LF, `encode` writes CR LF, and `parse` gives back what `encode` has written. Spaces belong
to their cell. A line without anything in it is no row, so a row of one empty
cell has quotes. A cell that starts with `=` is a formula to a spreadsheet,
and `encode` writes it as it is.

### What the CSV suite leaves

The [suite](csv_spec.lyr) checks the bytes of a quoted carriage return. A round
trip alone misses the quotes because the reader also accepts a bare return.

`lyr test --mutate //std/encoding:csv_spec` leaves two changes to
[`before_return`](csv.lyr). Both skip the guard for an empty cell before LF.
The reader skips empty lines before it starts a row, so such a cell follows
a separator. No separator is CR. Looking back one byte therefore leaves the
end of the cell at LF, just as the guard does.

## XML

[xml.lyr](xml/xml.lyr) reads a document of XML 1.0 into a tree of elements and texts,
and writes such a tree:

```lyren
let env.core.num.(u32)
let env.std.encoding.xml
let env.std.io.print

let menu := "<menu><tea price='3'>Assam &amp; milk</tea><tea>Sencha</tea></menu>"

let show_teas : [xml.node] -> u32 :=
  | teas -> match teas with
    | [] -> 0
    | [first, ..rest] ->
      let price := match xml.attribute "price" first with
        | xml.found some -> some
        | xml.missing    -> "?"
      let _ := xml.text_of first |> print.text
      let _ := print.text " costs "
      let _ := print.line price
      show_teas rest

let main : u32 -> u32 :=
  | _ -> match xml.parse menu with
    | xml.wrong (at := at, flaw := why) ->
      let _ := print.decimal at
      let _ := print.text    ": "
      xml.explain why |> print.line
    | xml.parsed root -> xml.inside "tea" root |> show_teas
```

```text
Assam & milk costs 3
Sencha costs ?
```

| Function | Answer |
| --- | --- |
| `parse text` | `parsed root`, or `wrong (at, flaw)` with the first index that does not fit |
| `inside name it` | The elements with a name right inside of an element |
| `attribute name it` | `found text` or `missing` |
| `text_of it` | All the text of a node at any depth |
| `encode it` | `written text`, which `parse` reads as the same tree, or `unfit flaw` |
| `explain flaw` | A sentence for a flaw |

A node is `element (name, attributes, children)` or `data text`. Line breaks and entities
are already the characters that they stand for. Marked sections are text like any other,
and two texts never stand side by side. Comments and instructions are left out.

While a document is not complete, its flaw is `no_end`. The reader takes UTF-8 only. It
refuses a document that declares entities of its own, so ten lines cannot become a
gigabyte, and it never opens the file that a `DOCTYPE` names. A name keeps its prefix, as
in `svg:path`, and nothing looks up what the prefix stands for.

A tree takes about 25 times as much memory as a text with many small elements. One MiB
holds the tree of 40 KB of such a text, and 15 MiB that of 670 KB.

[characters.lyr](xml/characters.lyr) has the rules for single characters and names.

## JSON

[json.lyr](json/json.lyr) reads a text as RFC 8259 defines it. It goes over
the text once, leaves it as it is and makes a table of its values. A value is a
row of this table, and `json.root` is the whole text.

```lyren
let env.core.num.(u32)
let env.s0.mem.(bytes)
let env.std.encoding.json

// The line of a position in a request, or 0.
let line_of : bytes -> u32 :=
  | request -> match json.parse request with
    | json.wrong  _   -> 0
    | json.parsed doc -> match json.find "/params/line" doc json.root with
      | json.missing    -> 0
      | json.found line -> match json.integer_of doc line with
        | json.natural  word -> word
        | json.negative _    -> 0
        | json.other         -> 0
```

| Function | Answer |
| --- | --- |
| `parse text` | `parsed document`, or `wrong at` with the index of the first byte that does not belong there |
| `parse_lines text` | The same for a text in JSON Lines, with one value on each line. The root is an array of them. |
| `parse_into table text start stop` | The same as `parse` for a part of a text and a table of the caller |
| `kind_of document value` | `object`, `array`, `string`, `number`, `yes`, `no` or `null` |
| `text_of document value` | What a string means. Any other value has its source as text. |
| `text_width document value`, `text_into region document value at` | How many bytes that takes, and the same into a region of the caller |
| `is words document value` | Whether the value is a string that means these words |
| `is_true`, `is_null`, `is_string`, `is_array document value` | Whether the value is `true`, `null`, a string or an array |
| `is_same document a b` | Whether two values stand in the text with the same bytes |
| `integer_of document value` | `natural word`, `negative word` or `other` |
| `source_of document value` | Where the value starts and stops in the text |
| `print_source document value` | 0, after it wrote the value to the output as it stands in the text |
| `member name document value` | `found value` for a name of an object, or `missing` |
| `find pointer document value` | The same for a JSON Pointer of RFC 6901, such as `"/params/line"` or `"/items/0"` |
| `inside document value` | The first row that a container holds and the row after its last one |
| `after document row`, `value_of name` | The next item or name, and the value of a name |

An object with the same name twice is wrong, since two programs can read it in
two ways. So is an escape for half of a pair of UTF-16. The nesting has no
limit. The text has to be UTF-8, and
[`utf8_valid_prefix`](../text/README.md#borrowed-text) checks that.

Files in JSON Lines hold most of the cases of this repository. `inside` gives
the lines of such a text, and `after` goes from one to the next:

```lyren full
let env.core.num.(u32)
let env.std.(encoding.json, io.print)

// Print the name of each line.
let names : json.document -> u32 -> u32 -> u32 :=
  | doc end line -> match line with
    | _ when line = end -> 0
    | _ -> (
      let _ := match json.member "name" doc line with
        | json.found name -> json.text_of doc name |> print.line
        | json.missing    -> 0;
      names doc end (json.after doc line)
    )
```

A row takes twelve bytes, and `parse` and `parse_lines` make a table that is
large enough. A program that reads one text after the other, such as a server,
can use one table for all of them with `parse_into`.

[strings.lyr](json/strings.lyr) checks a string with the
[Full escape reader](quoted/json_escapes.lyr). A JSON Lines value ends at
its line break even when more bytes follow in the same slice. A bad hex
digit in the first escape fails at that digit. A missing or invalid second
half of a surrogate pair fails at the first backslash. Run
`lyr test //std/encoding:json_spec --jobs 1` for both cases.

The [Full writer](quoted/json_output.lyr) chooses one spelling for measuring,
writing into a slice and printing. Its byte writer checks the entire escape
before changing the slice. The S0 `into` adapter still traps on a short region.

| Function | Answer |
| --- | --- |
| `strings.encode text` | The text in quotes |
| `strings.into region text at`, `strings.width text` | The same into a region of the caller, and how many bytes that takes |
| `strings.print text`, `strings.print_part text start stop` | 0, after it wrote the text in quotes to the output |
| `strings.decode text` | `means data`, or `wrong at` as above |
| `strings.check text at stop` | `ends at` for the string that starts at an index of a larger text, or `fails at` |
| `strings.decoded_width text at`, `strings.decode_into region text start at` | How many bytes a checked string means, and those bytes into a region |
| `strings.means_part words start stop text at` | Whether a checked string means a part of another text |
