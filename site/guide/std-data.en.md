# CSV and text tables

Add up three expenses by category. Keep the comma in `train, bus` inside one cell, then line up the amounts so you can check the total by eye.

## Run two S0 programs {#run}

The examples use the S0 modules [encoding.csv](https://github.com/lyren-lang/lyren/blob/main/lyren/std/encoding/csv.lyr) and [text.table](https://github.com/lyren-lang/lyren/blob/main/lyren/std/text/table.lyr). The full dialect’s `env.std.table` supports hash collections. For a comparison of the two dialects, see [Using std](/learn/std/).

After [building the toolchain](/learn/boot/), run these commands in Bash from the repository root. Both programs carry their own input. Redirecting from `/dev/null` lets them finish without waiting for the terminal.

```text
lyr=$(cat .work/boot-path)
"$lyr" run lyren/std/examples/s0/expenses.lyr < /dev/null
"$lyr" run lyren/std/examples/s0/notes.lyr < /dev/null
```

Find the first program’s two lines in the [transcript](https://github.com/lyren-lang/lyren/blob/main/lyren/std/examples/s0/transcript.txt). Both runs have exit status zero. Save the second program’s output for the comparison below.

```text
tea         1280
train, bus   340
```

## Read a comma inside a cell {#quotes}

Here is the input from [expenses.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/std/examples/s0/expenses.lyr). The backslashes belong to the Lyren string literal. The CSV reader sees an ordinary double quote on either side of `train, bus`.

```lyren
let env.std.text.copy

let spent := copy.concat [
  "date,for,yen\n",
  "2026-12-01,tea,1200\n",
  "2026-12-03,\"train, bus\",340\n",
  "2026-12-09,tea,80\n",
]
```

Trace `csv.parse csv.comma spent`. The first row sets the width to three cells. On December 3 the first comma ends the date. The next comma lies inside quotes, so it and the following space belong to the category. The comma after the closing quote starts the amount. Splitting at every comma would give four cells and put ` bus"` in the amount column.

The [CSV tests](https://github.com/lyren-lang/lyren/blob/main/lyren/std/encoding/csv_spec.lyr) include a quoted cell spanning two lines. Splitting the file into lines before parsing would cut that cell in half. To include a literal quote inside a quoted cell, double it. The CSV field `"b""bb"` reads as `b"bb`.

## Choose how to handle uneven rows {#width}

The entry point separates malformed input, an empty file and a table with a first row. Only the program assigns that first row the role of column names.

```lyren
let env.core.num.(u32)
let env.std.(encoding.csv, io.print, text.table)

let main : u32 -> u32 :=
  | _ -> match csv.parse csv.comma spent with
    | csv.wrong (flaw := why, ..) -> csv.explain why |> print.line
    | csv.rows all -> match all with
      | [] -> 0
      | [names, ..rows] ->
        table.aligned "  " [table.left, table.right] (total names rows [] |> lines)
          |> print.text
```

To locate a bad row, keep `at` as well as `flaw` in the `csv.wrong` pattern. Try counting the bytes of `a,b,c\n\nd,e` from zero. The first line ends at 5, the empty line at 6 is skipped and `d` is at 7. That is where `csv.uneven_row` points, even though you only discover the missing cell at the end.

If varying widths are intentional, start with `csv.next csv.comma text 0`. For each `csv.row`, pass its `after` back as the next offset. Stop on `csv.ended` and report `csv.fails` separately. This reader still checks quotes. It leaves the decision about width to you.

## Look up a column and add the amount {#totals}

The example asks for a column by name. Follow the pipe in this helper from left to right.

```lyren
let env.s0.mem.(bytes)
let env.std.encoding.csv
let env.std.text.maybe

let cell : bytes -> [bytes] -> [bytes] -> bytes :=
  | name names cells -> csv.under name names cells |> maybe.or_value ""
```

For the middle purchase, `cell "yen" names cells` gives the text `340`. The [decimal reader](https://github.com/lyren-lang/lyren/blob/main/lyren/std/num/README.md) checks the entire field. On `digits.spells`, the program adds the parsed number to the category found under `for`. The first tea purchase opens a total of 1200, the trip opens a second total of 340 and the last purchase changes the first total to 1280.

Watch the two ways data can disappear. A missing column becomes the empty string in `cell`. Then `total` skips a row on either `digits.no_digit` or `digits.too_large`. A misspelled `yen` heading can therefore leave a perfectly rectangular file with no totals. To report that mistake once, check the header before processing purchases. Keep `csv.missing` distinct from `csv.found ""` until you decide what each should mean.

## Set the width by what the reader sees {#layout}

The helper `lines` converts each sum back to decimal text. In `table.aligned "  " [table.left, table.right]`, the two spaces separate columns. The category `train, bus` occupies ten positions, so `tea` needs seven spaces after it. The widest amount has four digits, so `340` needs one extra space before it. That puts both final digits in the same position.

The [layout tests](https://github.com/lyren-lang/lyren/blob/main/lyren/std/text/table_spec.lyr) put a second column beside `抹` and beside `abc`. The first takes two display positions and the second three, although each occupies three UTF-8 bytes. Padding by byte count would move the second column one place to the left beside `抹`.

## Write the same rows two ways {#output}

In [notes.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/std/examples/s0/notes.lyr), the input is one JSON object per line. The program looks up `name` and `cups` in that order, even when the count comes first in the object. It adds a heading and passes the same rows to two writers.

```lyren
let env.core.num.(u32)
let env.s0.mem.(bytes)
let env.std.encoding.csv
let env.std.io.print
let env.std.text.table

let show_both : [[bytes]] -> u32 :=
  | rows ->
    let all := [["name", "cups"], ..rows]
    let _   := table.markdown [table.left, table.right] all |> print.text
    csv.encode csv.comma all |> print.text
```

The Markdown writer treats the first row as headings. It escapes a vertical bar in a cell and turns an internal line break into `<br>`. The CSV writer preserves the cell contents for another reader. Here is the end of the second run.

```text
name,cups
Mio,3
"Rémi, junior",12
Aki,
```

The quotes protect the comma in the name. The final comma preserves the empty count that the example supplied for Aki. The [CSV writer](https://github.com/lyren-lang/lyren/blob/main/lyren/std/encoding/README.md) ends each row with CR LF. The example’s `show` helper changes the line endings for the terminal. Use the encoded bytes directly when you need the file form.

## Exercise — find the lost purchase {#exercise}

Replace only the last purchase in `spent` with each line below in turn. The first has a space before 80. The second ends immediately after `tea`. Predict whether you will see a tea total and, if so, how much.

```text
2026-12-09,tea, 80
2026-12-09,tea
```

## Solution — check the row before the number {#solution}

The first row still has three cells. CSV preserves the space, so the decimal reader sees a non-digit at position zero. The example skips that purchase. Tea stays at 1200 and the trip still costs 340.

The second row has only two cells. Parsing the whole file fails with `csv.uneven_row` before `total` runs, so neither total appears. Now put a comma after `tea` and leave the amount blank. The row has three cells again. The [number tests](https://github.com/lyren-lang/lyren/blob/main/lyren/std/num/spec.lyr) confirm that the empty field fails at position zero. This last change brings back the two totals while still losing the purchase.
