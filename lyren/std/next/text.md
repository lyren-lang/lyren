# Texts

`env.std.text` finds, cuts and changes a text. The text comes last, so a pipeline
reads in order. The [laws](#signatures-and-laws) say what each function gives.

```text
$ cat settings.lyr
let env.std.text

let source : string := """
  # The window
  width = 88

  title = 1 + 1 = 2
  """

let main :=
  | () -> text.lines setting "" (string.view source)

let setting : string -> str -> string :=
  | shown line -> match text.cut "=" line with
    | none               -> shown
    | some (name, value) -> "${shown}[${text.trim name}: ${text.trim value}]"
$ lyr exec settings.lyr
value "[width: 88][title: 1 + 1 = 2]"
```

| Function | Answer |
| --- | --- |
| `byte_len` | How many bytes the text has, as `str.len` says |
| `equal x` | Whether the text has the same bytes as `x` |
| `canonical_equal x` | Whether a reader sees the same letters as in `x`, however they are [spelled](#canonical-equivalence) |
| `is_nfc` | Whether each letter has its accents in one character where there is one |
| `nfc` | The text [in that spelling](#one-spelling-for-each-text), as a `normalized` |
| `as_str` | The text of a `normalized` |
| `starts x`, `ends x`, `has x` | Whether `x` stands at the start, at the end or anywhere |
| `matches pattern` | Whether all of the text follows a pattern such as `*.lyr` |
| `find x`, `find_last x` | The first or the last offset of `x`, or `none` |
| `count x` | How often `x` stands in the text, without overlap |
| `cut x`, `cut_last x` | What stands before and after the first or the last `x`, or `none` |
| `drop_start x`, `drop_end x` | The text without the `x` at that end, or `none` if it has none there |
| `trim`, `trim_start`, `trim_end` | The text without the blanks at both ends or at one |
| `split x step made` | What `step` makes of the parts between the `x`, one after another |
| `lines step made` | The same for the lines, without their ends |
| `words step made` | The same for the words, which are the runs without a blank |
| `parts x` | The parts between the `x` as a [list](list.md) of texts |
| `join x` | The texts of a list with `x` between each two |
| `repeat n` | The text `n` times |
| `replace x y` | The text with `y` in the place of each `x` |

- All but `nfc` and the last four copy nothing. What they give is a part of the text that they
  read, so it may not outlive that text. A function that makes a text and gives
  `text.trim` of it is an ownership error.
- `equal` compares bytes and nothing else. A zero and a U+FEFF count, `が` differs from
  `か` with the mark U+3099, and `Ａ` and `a` differ from `A`. `ascii.same` leaves out the
  case of the ASCII letters. `canonical_equal` does not
  tell apart what a [reader](#canonical-equivalence) cannot.
- `*` is the only sign of a pattern. It stands for any text, also for an empty one and
  for a `/`. Every other character stands for itself, so no pattern is wrong, and there
  is none for a real `*`.
- `drop_end ".lyr"` gives `none` for a name without that ending, so a program cannot
  take the wrong bytes off. `text.trim` always has an answer.
- The empty text stands at every offset. So `find ""` gives 0 and `cut ""` gives the
  empty text and the whole one. As a gap it would never end, so `split ""` gives the
  whole text as one part, and `replace ""` changes nothing.
- A blank is a space or one of the ASCII bytes 9 to 13. Other blanks of Unicode, such
  as U+2003, stay.
- A native program has [room](../../generate/program.md) for 262,144 texts at once for each
  16 MiB, and a text ends [with its owner](../../generate/runtime.md#room-of-texts), except
  those in an array. A search takes none, and neither does a part, a line or a word that a
  fold gives. `repeat` takes one for each time and `replace` one for each gap, though most
  of them end at once. A [builder](builder.md) takes one for the whole text.
- `split`, `lines` and `words` are folds, so they need no storage. `step` takes what the
  parts before made, and then a part. `text.parts "," line |> text.join "; "` goes the
  way over a list instead.

The [programs](../../../tests/next/text/) try chosen texts and the laws. Python's
bytes give the lines of their [transcript](../../../tests/next/text/transcript.txt).
[equal.lyr](../../../tests/next/text/equal.lyr) runs the comparisons of
[INF.TEXT.025 to 030](../../.x/tests/operations/unicode/comparison.lyr) and more beside
them, also as a native program. [byte_len.lyr](../../../tests/next/text/byte_len.lyr) does
so for [INF.TEXT.013 to 018](../../.x/tests/operations/unicode/units.lyr). These cases stay
pending, since they expect the type `index` where the checker says `u32`, as for `str.len`.

## Signatures and laws

These are the operations of env.std.text. x and t are any texts, "" is the empty one
and + puts one text behind another. An offset counts bytes. A blank is the byte 32 or
one from 9 to 13.

| Path | Inputs | Result |
| --- | --- | --- |
| text.byte_len | str | u32 |
| text.equal, canonical_equal, starts, ends, has, matches | str, str | bool |
| text.is_nfc | str | bool |
| text.nfc | str | normalized |
| text.as_str | ref normalized | str |
| text.find, find_last | str, str | option u32 |
| text.count | str, str | u32 |
| text.cut, cut_last | str, str | option (str, str) |
| text.drop_start, drop_end | str, str | option str |
| text.trim, trim_start, trim_end | str | str |
| text.split | str, b -> str -> b / e, b, str | b / e |
| text.lines, words | b -> str -> b / e, b, str | b / e |
| text.parts | str, str | list string |
| text.join | str, ref (list string) | string |
| text.repeat | u32, str | string |
| text.replace | str, str, str | string |

A str in a result is a part of the last input, and that of as_str ends with its
normalized. Find gives the least offset at which its first input stands in the last
one, and find_last the greatest. Trim_start leaves
out the longest prefix of blanks and trim_end the longest suffix. Split calls its step
once for each part, from left to right, and lines once for each line, which ends at a
line feed and leaves out one carriage return before it.

```text
byte_len (x + t) = byte_len x + byte_len t
equal x t if and only if x and t have the same length and the same byte at each offset
starts x t if and only if find x t = some 0
ends x (t + x) and starts x (x + t)
is_nfc (as_str (nfc t)), and as_str (nfc t) = t if and only if is_nfc t
canonical_equal x y if and only if as_str (nfc x) = as_str (nfc y)
matches p t if and only if p = t, if p has no *
matches (p + "*" + q) t if and only if t = a + b, matches p a and ends q b,
  if q has no *
cut x t = some (a, b) where t = a + x + b and a is the shortest such part
cut_last x t = some (a, b) where t = a + x + b and b is the shortest such part
drop_start x (x + t) = some t
drop_end x (t + x) = some t
trim t = trim_start (trim_end t)

split "" step made t = step made t
split x step made t = step made t, if x is not in t
count x t + 1 = the number of parts of split x
split x step made (a + x + t) = split x step (step made a) t, if cut x gives a
join x (parts x t) = t
join y (parts x t) = replace x y t, if x is not ""
replace "" y t = t
replace x x t = t
repeat 0 t = ""
repeat (n + 1) t = t + repeat n t
```

A [program](../../../tests/next/text/text_laws.lyr) tries the laws on nine gaps and
fourteen texts, and [another](../../../tests/next/text/join.lyr) those of `join` and
`parts`. Those of `nfc` have [programs](#one-spelling-for-each-text) of their own.

## ASCII

`env.std.text.ascii` tells the bytes of a text apart by their class, and works on
texts whose case does not matter, such as the names in a header or in a host.

```text
$ cat header.lyr
let env.std.(text, text.ascii)

let main :=
  | () -> match text.cut ":" "Content-Type: text/html; charset=utf-8" with
    | none -> "no header"
    | some (name, value) -> match ascii.same name "content-type" with
      | true  -> kind (text.trim value)
      | false -> "another header, ${ascii.lower name}"

let kind : str -> string :=
  | value -> match ascii.span in_kind value with
    | (family, _) -> "a file of ${ascii.upper family}"

let in_kind : ascii.class -> bool :=
  | ascii.lower_letter -> true
  | ascii.upper_letter -> true
  | _                  -> false
$ lyr exec header.lyr
value "a file of TEXT"
```

| Function | Answer |
| --- | --- |
| `class_of byte` | `control`, `blank`, `digit`, `upper_letter`, `lower_letter`, `mark` or `beyond` |
| `span keep` | The longest start whose bytes have a class that `keep` admits, and the rest |
| `same a b` | Whether two texts are equal without regard to case |
| `lower`, `upper` | The text with each of the 26 letters small, or as a capital |

- The seven classes hold each of the 256 bytes once. `beyond` is a byte from 128 on,
  which is a piece of a longer character. A `keep` that names all classes but one is
  refused until it says what that one does.
- `lower` and `upper` leave every other letter as it is, so é stays é. For ASCII
  names that is what the formats ask for, and it does not depend on a language.
- The two parts of a `span` make the text again, so a reader goes on with the rest.
- `same` builds nothing. `lower` and `upper` build one text.

```text
class_of c for c in 0 to 127 is what Python's string module says:
  blank = whitespace, digit = digits, mark = punctuation
span keep t = (a, b) where t = a + b, and no byte of a has another class
same x y if and only if lower x = lower y
lower (upper t) = lower t
lower (lower t) = lower t and upper (upper t) = upper t
```

The [programs](../../../tests/next/text/ascii/) print the class of each byte of ASCII
and try these laws on sixteen texts. Python gives the lines of their
[transcript](../../../tests/next/text/ascii/transcript.txt).

## Characters

`env.std.text.utf8` reads a text by its characters, where the other modules count
bytes. A character is one scalar value of Unicode, given as its number.

```text
$ cat column.lyr
let env.std.(text, text.utf8)

let main :=
  | () -> mark "naïve" "ein naïve Idee, très naïve"

let mark : str -> str -> () / log :=
  | word line -> match text.cut_last word line with
    | none -> log "no ${word}"
    | some (front, _) -> (
      log "${line}";
      log "${text.repeat (utf8.count front) " "}${text.repeat (utf8.count word) "^"}"
    )
$ lyr exec column.lyr
ein naïve Idee, très naïve
                     ^^^^^
value ()
```

| Function | Answer |
| --- | --- |
| `count` | How many characters the text has |
| `next` | The number of the first character and the text behind it, or `none` |
| `fold step made` | What `step` makes of the numbers, one after another |
| `cut n` | The first `n` characters, and the rest |
| `within n` | The longest start of whole characters in at most `n` bytes, and the rest |

- A `str` is always valid UTF-8, so no answer is an error. The bytes of a file may be no
  text, and a `bytes` is refused where a text is asked for.
- `cut` and `within` never take more than there is: `cut 9 "abc"` is `("abc", "")`. Their
  two parts make the text again.
- `within` is for a field with a limit in bytes. It leaves room rather than half a
  character.
- What a reader sees as one letter can be several characters. An e and the accent U+0301
  count as two, and é as one.
- `cut`, `next` and `within` copy nothing. A `fold` reads each character once.
- A [builder](builder.md) goes the other way. Its `add_char` puts the character with a
  number behind a text.

```text
count (x + y) = count x + count y
cut n t = (a, b) where t = a + b, and a has n characters or b is empty
within n t = (a, b) where t = a + b, a has at most n bytes, and
  b is empty or its first character does not fit any more
next t = none if t is empty, else some (c, b) where cut 1 t = (a, b) and a is c
```

The [programs](../../../tests/next/text/utf8/) read both ends of each length in UTF-8 and
try the laws on twelve texts and all pairs of them. Python's `ord` and `encode` give the
lines of their [transcript](../../../tests/next/text/utf8/transcript.txt).
[One](../../../tests/next/text/utf8/every.lyr) asks for each count of characters and bytes.

## Canonical equivalence

The letter が is one character, or か and the mark U+3099. Both look the same, and two
marks of a letter can come in two orders. Unicode calls such texts canonically
equivalent, and NFC is the spelling with one character where there is one.

```text
$ cat names.lyr
let env.std.text.(canonical_equal, equal, is_nfc)

let main :=
  | () -> (
    let typed := "が";
    let named := "か\u{3099}";
    log "${equal typed named} ${canonical_equal typed named}";
    log "${is_nfc typed} ${is_nfc named}"
  )
$ lyr exec names.lyr
false true
true false
value ()
```

- The answers are those of [UAX 15](https://www.unicode.org/reports/tr15/) for Unicode
  17.0.0, which the [profile](../../.x/spec/03-syntax.md) pins. Neither function makes a
  text or asks for memory, however many marks a letter has.
- Width, case and compatibility count: `Ａ` is not `A`, `ß` is not `ss` and `ﬁ` is not
  `fi`. `ascii.same` leaves out the case of ASCII.
- Two texts in NFC need not make one: か and U+3099 are in NFC, and `"か\u{3099}"` is not.
- A text of ASCII is decided without a look at a table, in one pass over its bytes. A
  character of Japanese or Korean takes about 50 ns in a native program on an Apple M5.
  `canonical_equal` looks only at the letters around a difference.
- The [tables](text/normal/forms.lyr) have 20,858 bytes. On Linux x86-64 a native program
  with both functions grows by 93 KB, and by 10 KB more with `nfc`. One that uses none of
  the three has nothing of them.

The tables come from those of the [S0 package](../text/unicode/README.md#make-a-table-again),
which has the `nfd` of a text too. The
[programs](../../../tests/next/text/normal/) try rows of the official test, every scalar
and every pair that can join. For these two functions, the numbers in their
[transcript](../../../tests/next/text/normal/transcript.txt) are what that package gives.

### One spelling for each text

`nfc` gives the spelling with one character where there is one. A program that keeps its
names in NFC can compare them as bytes, so they fit as the keys of a [map](map.md).

```text
$ cat keys.lyr
let env.core.effect.(log)
let env.std.text.(as_str, equal, nfc)

let main :=
  | () -> (
    let typed := nfc "が";
    let named := nfc "か\u{3099}";
    log "${as_str named} ${equal (as_str typed) (as_str named)}"
  )
$ lyr exec keys.lyr
が true
value ()
```

- A text that is in NFC comes back as it is. `nfc` then reads it once, asks for no memory
  and gives a loan of it. Any other text becomes a new one, and `nfc` fails with `oom` if
  there is no room for it.
- `as_str` lends the text of either. That loan ends with the `normalized`, so a function
  that makes one and gives `as_str` of it is an ownership error.
- `nfc` copies what stands in front of the first change and takes the rest apart. Its time
  grows with the length of the text, also for a letter with many thousands of marks. On
  Linux x86-64 a native program needs 100 to 200 ns for each character of a text in NFD.
- The new text can be longer. U+0958 has no place in NFC, so two characters stand for it.
- `text.normal` has the two constructors. `unchanged text` says that the text was in NFC and
  `rewritten text` has the new one. The checker does not hide the constructors of a public
  type yet, so a program can write `unchanged` around any text. Take a `normalized` from `nfc`
  alone, or ask `is_nfc` again where a wrong one would do harm.
- The `nfc_in` of [chapter 14](../../.x/spec/14-data.md#text-operations), which takes its
  memory from a provider of the caller, is not here yet.

The [numbers](../../../tests/next/text/normal/nfc.lyr) of twenty short texts and the
[NFC of every scalar](../../../tests/next/text/normal/made.lyr), alone and between two
characters, come from UAX 15 and the data files of Unicode 17.0.0, not from this module.
[rows.lyr](../../../tests/next/text/normal/rows.lyr) tries the laws above on each pair of
its rows. nfc.lyr also has the texts of [INF.TEXT.049 to
054](../../.x/tests/operations/unicode/domains.lyr). These cases stay pending. They
compare the type that the checker infers, and its [verdict](../../.x/tests/README.md) does
not spell a type that another module declares, such as `normalized`.

## Places

`env.std.text.place` turns an offset into what a reader looks for: a line, a column and
a mark below the line. The offset comes from `text.find` or from the problem `stray` of
[env.std.parse](parse.md).

```text
$ cat todo.lyr
let env.std.(text, text.place)

let source : string := """
  Read the names.
  Sort them by é, TODO: ask how
  """

let main :=
  | () -> match text.find "TODO" (string.view source) with
    | none -> log "nothing left"
    | some offset -> (
      let spot := place.at offset (string.view source);
      log "notes.txt:${spot.line}:${spot.column}";
      log "${place.line offset (string.view source)}";
      log (place.mark offset (string.view source))
    )
$ lyr exec todo.lyr
notes.txt:2:17
Sort them by é, TODO: ask how
                ^
value ()
```

| Function | Answer |
| --- | --- |
| `at offset` | The `line` and the `column` of an offset, both counted from 1 |
| `line offset` | The line around it, without its end |
| `mark offset` | Blanks and a `^` that stand below the offset |

- A column counts characters, so the é above counts once. A letter that a terminal draws
  two columns wide counts once too, and the mark is then too far left.
- `mark` keeps the tabs before the offset, so it is right at every width of a tab.
- Each number is an offset. One inside of a character stands for its start, and one
  behind the end for the end. The place of a line feed is the end of its line.
- Each call reads the text from its start. A program that asks for many places of a long
  text is better off with a table of its lines, which is not here.

The [programs](../../../tests/next/text/place/) ask for each offset of ten texts,
including [edge cases](../../../tests/next/text/place/edges.lyr) with `u32::MAX`
offsets and marks of 31 to 1,602 blanks. Python's `count`, `rfind` and `decode` give
the lines of their [transcript](../../../tests/next/text/place/transcript.txt).

## Units of UTF-16

`env.std.text.utf16` counts as JavaScript, Windows and a language server do. Their
texts are rows of units of 16 bits, and a character from 65536 on takes two of them.
An editor names a column in units, and a text here is UTF-8.

```text
$ cat page.lyr
let env.std.text.utf16

let main :=
  | () -> (
    log "${utf16.units "aé😀b"}";
    log (shown (utf16.place_of 2 "aé😀b"));
    log (shown (utf16.place_of 3 "aé😀b"));
    log (shown (utf16.place_of 9 "aé😀b"))
  )

let shown : utf16.place -> string :=
  | utf16.at_offset at -> "at byte ${at}"
  | utf16.inside    at -> "inside the character at byte ${at}"
  | utf16.past_end     -> "past the end"
$ lyr exec page.lyr
5
at byte 3
inside the character at byte 3
past the end
value ()
```

| Function | Answer |
| --- | --- |
| `encode code` | `unit u` for a character below 65536, `pair (high, low)` for one above, and `no_scalar` for a half of a pair or a number from 1114112 on |
| `decode high low` | The number of the character that the two halves make, or `none` |
| `units text` | How many units the text takes |
| `place_of count text` | `at_offset n` for the byte where so many units end, `inside n` if they end between the halves of the character at byte `n`, or `past_end` |

- A text is valid UTF-8, so `units` reads only the first byte of each character.
- `place_of` reads the text from its start. For many columns of one line, cut the line
  out first.
- Nothing here makes a text from units. Units can hold a half alone, which no text has.

```text
decode high low = some code, if encode code = pair (high, low)
place_of (units text) text = at_offset (str.len text)
```

A [program](../../../tests/next/text/utf16/utf16_laws.lyr) tries six laws on 10 texts
and on 16 numbers at the borders. It takes the characters of a text from `utf8`, so
`units` is not checked with itself. [Another](../../../tests/next/text/utf16/every.lyr) asks
for the place of each count of units.

The [cases](../../../tests/next/text/utf16/cases.lyr) have the units that Python's
`encode` with `utf-16-be` gives. The
[transcript](../../../tests/next/text/utf16/transcript.txt) runs them with the evaluator
and as a native program, and ends with the error for bytes in the place of a text.

## Texts for C

A function of C reads a text up to the first zero. `env.std.text.terminated` makes such
a text and refuses one that has a zero inside, since C would lose the rest.

```text
$ cat name.lyr
let env.std.text.terminated

let bytes_for_c : str -> result u32 u32 / alloc, fail oom :=
  | text -> match terminated.of text with
    | ok t     -> ok (vec.len t.octets)
    | err zero -> err zero

let main :=
  | () -> with attempt
    (bytes_for_c "tea", bytes_for_c "a\u{0}b")
$ lyr exec name.lyr
value ok (ok 4, err 1)
```

`of text` is `ok t`, where `t.octets` has the bytes and one zero behind them, or `err n`
for the first zero at byte `n`. An empty text has the zero alone.
