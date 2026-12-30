# A small text editor

A terminal editor in the spirit of nano and kilo. It opens one file, moves by the
characters a reader sees, searches as you type and colours Lyren source. Every key goes
through a pure function from the editor to the next editor. The terminal is only a
place to read keys and draw rows, so a script of keys can run the same editor without
one.

| File | What it holds |
| --- | --- |
| [line.lyr](line.lyr) | clusters and cells of one line: wide characters, tabs and controls |
| [buffer.lyr](buffer.lyr) | the lines around the cursor as a zipper, and the edits on it |
| [key.lyr](key.lyr) | the keys that the bytes of a terminal spell |
| [search.lyr](search.lyr) | the next match from a place, around past the end |
| [editor.lyr](editor.lyr) | what each key does, the scrolling and the requests to save or quit |
| [paint.lyr](paint.lyr) | the colour classes of Lyren source, line by line |
| [screen.lyr](screen.lyr) | the rows, the status bar and the message line, with or without colour |
| [script.lyr](script.lyr) | keys written as text, and a session that presses them |
| [terminal.lyr](terminal.lyr) | raw mode through `stty`, reads, writes and saves |
| [main.lyr](main.lyr) | chooses a terminal session or a script from the arguments |

## Try it

```text
$ lyr build lyren/examples/editor/main.lyr --out .work/editor
$ .work/editor notes.txt
$ .work/editor lyren/examples/editor/editor.lyr
$ .work/editor
```

A name that does not exist yet opens an empty buffer, and Ctrl-S creates the file.
Without a name the buffer cannot be saved. The editor needs a terminal on its input,
and it reads the size of the window once at the start.

| Key | What it does |
| --- | --- |
| arrows | move by one character or line. Up and Down keep the column you aimed at |
| Home, End | go to the start or the end of the line |
| PgUp, PgDn | move by one screen |
| Enter, Backspace, Delete | split, join and delete lines and characters |
| Tab | insert a tab, shown up to the next multiple of 8 |
| Ctrl-S | save |
| Ctrl-Q | quit. With unsaved changes it asks: y saves and quits, n quits, Esc stays |
| Ctrl-F | search as you type |

In a search each letter moves the cursor to the next match from where the search
began. Ctrl-F goes to the match after it, Backspace shortens the text, Enter stays at
the match and Esc goes back to where the search began. The status bar shows the name,
`(modified)` and the line and column, which count characters, not bytes.

## Highlighting

A file whose name ends in `.lyr` gets colours, and any other file stays plain:

| Colour | What it marks |
| --- | --- |
| magenta | keywords such as `let`, `match` and `with`, and `:=`, `->`, `→` and `\|` |
| green | strings, also over several lines with `"""` |
| magenta inside green | the `${` and `}` of a hole. The code inside has its own colours |
| cyan | numbers |
| grey | comments |
| yellow | the type behind a `:` |
| blue | the names that the `let env.` imports at the top bring in |

[paint.lyr](paint.lyr) is pure: for a line and what the line before leaves open, it
gives the spans and what this line leaves open. The screen paints from the first line
of the file, so a string that starts above the window still colours the rows in it.
A test compares the coloured rows byte for byte.

## Script mode

`--script KEYS [FILE]` presses the keys written in the file KEYS on a screen of 10 rows
and 40 columns. It prints each screen asked for with `<show>`, what each save would
write, and the last screen. It never writes the file.

```text
$ lyr exec --native lyren/examples/editor/main.lyr -- --script demo/wide.keys
```

Each character in KEYS is a key and line breaks count for nothing. `<up>`, `<down>`,
`<left>`, `<right>`, `<home>`, `<end>`, `<pgup>`, `<pgdn>`, `<enter>`, `<bs>`,
`<del>`, `<esc>`, `<tab>` and `<C-a>` to `<C-z>` name the other keys, `<lt>` is `<` and
`<show>` prints the screen. Rows are printed between bars so that their blanks show.

## Design

`editor.press : ref size -> ref key -> editor -> editor` is the whole behaviour. A save
or the end of the session is a value of `request` in the editor, and the caller
answers it: the terminal writes the file, and a script prints what it would hold. The
caller also keeps the name of the file and the note under the status bar, such as
`saved notes.txt`.

The text is a zipper of the lines above, the line of the cursor and the lines below.
An edit copies only the line of the cursor, and a move to the next line moves one line
between the lists. Offsets in a line are bytes on a boundary of a character. Columns
on the screen are cells: a wide character takes two, a control character shows as
`?`, and a tab fills to the next stop.

## Tests

[tests.lyr](tests.lyr) checks clusters and cells, the buffer, the decoding of keys,
the search, the colour spans and whole sessions of keys, including coloured frames.
The [transcript](transcript.txt) runs those tests, the scripts in [demo](demo) and the
two errors of the arguments, and a [test](../../build/tests/transcript.lyr) replays it.

```text
$ lyr exec --native lyren/examples/editor/tests.lyr
$ lyr exec --interpret lyren/examples/editor/tests.lyr
```

## What the language and the backend made harder

The program works around these limits of this revision:

- The direct compiler does not take a program with the `process` effect, so the
  editor builds through the generator. A function there has room for 62 words, and a
  record update holds the record about three times. The editor keeps eight fields,
  and the size of the screen, the file name and the note live with the caller.
- The generator turns a self call into a jump only when nothing is left to free after
  it. A loop that builds a string, updates a record or drops an input in its own body
  grows the stack, and a few hundred keys used it up. The loops in
  [script.lyr](script.lyr), [terminal.lyr](terminal.lyr) and [screen.lyr](screen.lyr)
  do that work in helpers, such as `cleared` for a note that a key replaces.
- A clause with a `when` guard that updates a record with a list field stops a native
  build with `N38 rejected ownership`. [buffer.lyr](buffer.lyr) matches on a `bool`
  and calls a helper for each side.
- A pattern through a `ref` on a constructor whose payload holds a string is
  `N31 unsupported pattern`, so the state of a search holds only numbers and the text
  of the search lives in the editor.
- A pattern variable whose name is a constructor in scope matches that constructor.
  [screen.lyr](screen.lyr) imports the class `name`, so no binding there is called
  `name`.
- Arguments reach a program only when it runs natively, and the evaluator does not run
  the operations of the host. The tests run in both, the editor only natively.
- The editor has no room to keep the colour state of each line, so each screen scans
  from the first line. Lines above the window without a quote are skipped. On an
  Apple M4, a screen near the end of a 10,000-line Lyren file takes about 12 ms, or
  50 ms when every line holds a string.
