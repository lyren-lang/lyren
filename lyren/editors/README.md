# Editor setup

`lyr editor` lists the editors that it can connect to [lyr lsp](../lsp/README.md) and
[lyr dap](../cli/dap.md).
`lyr editor setup` installs the files that each editor needs.

```sh
lyr editor
lyr editor setup --dry-run
lyr editor setup
lyr editor setup neovim helix
lyr editor remove --dry-run
lyr editor remove
```

Without names, setup selects the editors found in the current home and
removal every supported editor. Names select exactly those editors, even
when they were not found.

| Editor | Found when one of these exists | Setup writes |
| --- | --- | --- |
| `neovim` | `$XDG_CONFIG_HOME/nvim`, `$XDG_DATA_HOME/nvim` | `$XDG_DATA_HOME/nvim/site/pack/lyren/start/lyren` |
| `vim` | `~/.vim`, `~/.vimrc`, `$XDG_CONFIG_HOME/vim/vimrc` | `~/.vim/pack/lyren/start/lyren` |
| `helix` | `$XDG_CONFIG_HOME/helix` | a block in `$XDG_CONFIG_HOME/helix/languages.toml` |
| `emacs` | `~/.emacs.d`, `~/.emacs`, `~/.emacs.el`, `$XDG_CONFIG_HOME/emacs` | `lyren/lyren-mode.el` and a block in the init file |
| `vscode` | `~/.vscode/extensions` | extension folder and an entry in `extensions.json` |
| `vscodium` | `~/.vscode-oss/extensions` | the same below `~/.vscode-oss/extensions` |
| `cursor` | `~/.cursor/extensions` | the same below `~/.cursor/extensions` |
| `windsurf` | `~/.windsurf/extensions` | the same below `~/.windsurf/extensions` |
| `sublime` | the Sublime Text 4 directory | `Packages/Lyren` in that directory |
| `jetbrains` | the JetBrains configuration directory | a TextMate bundle in `$XDG_DATA_HOME/lyren/textmate` |

`XDG_CONFIG_HOME` defaults to `~/.config` and `XDG_DATA_HOME` to
`~/.local/share`. Setup follows each editor's own lookup order:

- Vim reads `$XDG_CONFIG_HOME/vim` only without `~/.vimrc` and
  `~/.vim/vimrc`. Setup then writes there instead of `~/.vim`.
- Emacs keeps `~/.emacs.d` when it, `~/.emacs` or `~/.emacs.el` exists, and
  otherwise uses `$XDG_CONFIG_HOME/emacs` once that exists. The init file is
  `~/.emacs.el`, then `~/.emacs`, then `init.el` in that directory.
- On a home with `~/Library/Application Support`, as every Mac home has,
  Sublime Text uses `Sublime Text` and JetBrains IDEs `JetBrains` there.
  Elsewhere they use `$XDG_CONFIG_HOME/sublime-text` and
  `$XDG_CONFIG_HOME/JetBrains`.

## What works after setup

The Vim and Neovim packages contain `ftdetect/lyren.vim`,
`ftplugin/lyren.vim` and `syntax/lyren.vim`. They give `.lyr` files the
`lyren` filetype, `//` comments for commenting commands, two-space
indentation and highlighting for reserved words, numerals, ordinary and
multiline strings, character literals and comments.

The Neovim package adds `lsp/lyren.lua` and `plugin/lyren.lua`. Neovim 0.11
and later start `lyr lsp` for every Lyren buffer, with the nearest
`.config.lyr` or `.git` directory as root. The server publishes diagnostics,
answers hover requests (`K`), completes math mnemonics such as `\forall`
and formats a whole document (`:lua vim.lsp.buf.format()`). The plugin
turns on Neovim's built-in LSP completion with `autotrigger` for the
`lyren` client only. Type a backslash for math mnemonics or a dot after
an annotated record variable for [its fields](../lsp/completion.md) in the
full dialect. Use `<C-y>` to accept an item. The omnifunc
(`<C-x><C-o>`) works too. Other languages keep their own completion. The
server offers [semantic highlighting](../lsp/native/README.md#semantic-tokens)
of resolved names and [local rename](../lsp/rename.md) in the full dialect.
At an argument of a call, use `:lua vim.lsp.buf.signature_help()` to see
the [declared type and active parameter](../lsp/native/README.md#signature-help).
To keep the files without starting the server, call `vim.lsp.enable('lyren', false)` in your
configuration.

Vim has no built-in LSP client. Setup installs no client plugin, so Vim
gets the filetype, comment settings and highlighting only.

The Helix block declares the `lyren` language for `.lyr` files with `//`
comments, two-space indentation, `.config.lyr` as root marker and `lyr lsp`
as its language server. Helix 23.10 and later read this form. Helix
highlights only with a tree-sitter grammar, and there is no Lyren grammar,
so Lyren text stays unhighlighted in Helix.

The Emacs file defines `lyren-mode` with `//` comments, two-space
indentation and highlighting for reserved words and numerals, where
strings and character literals keep the string syntax, and selects it for
`.lyr` files. With Emacs 29 or later it registers `lyr lsp` with the
built-in Eglot client and starts Eglot in every Lyren buffer. Earlier
releases keep the mode without the server. The init block loads the mode
file by absolute path.

VS Code, VSCodium, Cursor and Windsurf share one declarative extension,
`lyren.lyren` version 0.1.0, in `lyren.lyren-0.1.0` below the editor's
extensions directory. It contributes the `lyren` language for `.lyr` files,
`//` comments, bracket matching and auto-closing pairs, and a TextMate
grammar for reserved words, numerals, strings, character literals and
comments. A character literal ends at its next quote or at the end of its
line, as the lexer ends it, so the quote of `'"'` opens no string. These editors
start a language server only from extension code, and this repository
ships no JavaScript, so **the extension does not start `lyr lsp`**. There
is no hover, completion or formatting in these editors yet. A debugger needs no
such code, so the extension [starts `lyr dap`](#debugging). Other Lyren
extensions, such as a proof view, should depend on `lyren.lyren` instead
of contributing the language again.

The extension also contributes the problem matcher `$lyren`. It reads the
first line of each `lyr check` or `lyr lint` diagnostic,
`PATH:LINE:COLUMN  error[CODE] TITLE`, so a task you define puts the
findings in the Problems view. For example, in `.vscode/tasks.json`:

```json
{
  "version": "2.0.0",
  "tasks": [{
    "label": "lyr check",
    "type": "process",
    "command": "lyr",
    "args": ["check", "${file}"],
    "problemMatcher": "$lyren"
  }]
}
```

Setup never writes project files such as this one. A task runs `lyr` from
the editor's `PATH`.

The editors load user extensions from the `extensions.json` registry in the
extensions directory, so setup adds one entry for `lyren.lyren-0.1.0` to its
array and keeps every other byte. Setup stops when the registry is missing,
because the editor has not run yet, when it already lists another
`lyren.lyren`, or when it is not a JSON array. To remove the extension, use
the editor's own Extensions view, which deletes the folder and the entry.
Close the editor before running setup, so it does not rewrite the registry
at the same time. When a file of the extension changes, setup also writes the
registry again with the same bytes. Without a new time on that file, VS Code keeps
what it has read from the extension before.

Sublime Text loads `Packages/Lyren` with a TextMate grammar
`Lyren.tmLanguage` for the same words, numerals, strings, character
literals and comments,
`Comments.tmPreferences` for Toggle Comment and `Lyren.sublime-settings`
for two-space indentation with spaces. Sublime Text reaches language servers
only through the LSP package from Package Control, which setup does not
install or configure, so there is no `lyr lsp` in Sublime Text.

JetBrains IDEs read TextMate bundles in the VS Code extension format, but
register a bundle only in their settings. Setup writes the same three files
as the VS Code extension to
`$XDG_DATA_HOME/lyren/textmate/lyren.lyren-0.1.0`. Add that folder once in
Settings, Editor, TextMate Bundles. Later runs update it in place. The
bundle gives highlighting and brackets, but neither `lyr lsp` nor `lyr dap`.

Zed is not supported. Zed adds a language only through an extension with a
tree-sitter grammar and compiled WebAssembly code, which Zed builds from a
grammar repository. Setup supports no other editor. `lyr editor` lists
exactly the editors above.

## Debugging

Setup registers [`lyr dap`](../cli/dap.md) under the name `lyren` where an editor can
start it. It runs a program of the full dialect in the evaluator.

| Editor | What you need | How to start |
| --- | --- | --- |
| Neovim | [nvim-dap](https://github.com/mfussenegger/nvim-dap) | `:lua require('dap').continue()` |
| Helix | Nothing else | `:debug-start file PATH`, or `Space G l`, Enter and the path |
| Emacs 29 or later | [dape](https://elpa.gnu.org/packages/dape.html) | `M-x dape`, then `lyren` |
| VS Code and its forks | A `launch.json` | F5 |

- **Neovim.** The plugin looks for nvim-dap whenever a buffer gets the `lyren` filetype,
  which also loads one that waits to be required. If you have set `dap.adapters.lyren` or
  `dap.configurations.lyren` before, yours stays.
- **Helix.** Helix calls its debugger experimental. In 25.07.1 the first stop selects no
  thread, so steps and variables are refused until you press `Space G s t`. Later stops
  need nothing. The sources of Helix after that release select it.
- **Emacs.** The entry in `dape-configs` debugs the file of the current buffer.
- **VS Code and its forks.** Choose *create a launch.json file* in the Run view with a
  Lyren file open. That writes a configuration for the current file. Without that file F5
  does nothing. Only VS Code itself has been tried.

Vim, Sublime Text and JetBrains IDEs get no debugger. They have none built in that takes
a command from a file.

## How setup protects your files

- **Opt-in.** Only `lyr editor setup` and `lyr editor remove` write. No other
  command, build or server touches editor files.
- **Preview.** `--dry-run` prints the same plan and writes nothing.
- **Ownership.** Every file that setup creates begins with a line saying
  that setup wrote it. The line and the marks around a block say `lyren editor
  setup`, after the language, whatever the command is called. Setup replaces such
  a file only when that line matches. Any other file at that path stops the run.
  That includes the files that `lr editor setup` wrote under its first name.
  Remove them first with that driver, `.work/boot.*/lr editor remove`, or
  delete them by hand, together with the blocks from `>>> lr editor setup >>>`
  to `<<< lr editor setup <<<` in `languages.toml` and the Emacs init file.
- **Blocks in your files.** In `languages.toml` and the Emacs init file,
  setup owns only the lines from `>>> lyren editor setup >>>` to
  `<<< lyren editor setup <<<`. Every byte outside them stays as it was. A file
  without the block gets it appended after one blank line, completing a
  last line that lacks LF. Setup stops instead of guessing when a marker is
  missing, repeated or out of order. In `languages.toml` it also stops when
  the rest of the file already names `"lyren"` or `language-server.lyren`,
  or writes the `language` or `language-server` table inline, since Helix or
  TOML would reject a second definition. Setup does not edit a file over
  256 KiB.
- **Links and limits.** A symbolic link, a directory, an unreadable file or
  a file over 1 MiB at any target stops the run too. Setup reports every
  such target before any write, then `No files changed.`
- **Idempotence.** Running setup again reports each target as unchanged and
  writes nothing.
- **Order of writes.** Setup first creates the missing directories. It then
  writes each file completely to `NAME.lyr-new` without following a link and
  renames it over the target. If a write fails after an earlier rename, the
  rows already printed list every changed file.
- **No project access.** Setup reads `HOME`, `XDG_CONFIG_HOME` and
  `XDG_DATA_HOME` from procfs, or on a Mac with `/usr/bin/printenv`. It checks for editor
  directories and follows links. It never reads the working directory or a
  workspace manifest. It neither starts an editor nor downloads anything.
- **Pinned driver.** Every generated command for the server or the debugger is the
  absolute path of the packaged `lyr` beside this tool. Neither `PATH` nor a project can
  substitute another program. Run setup again after moving the package.
  `./x boot` does not
  [remove an install](../bootstrap/b0/native/README.md#old-installs) that an
  editor starts.
  `lyr lsp` itself never runs tasks, tests or user programs. `lyr dap` runs the
  program that you ask the editor to debug.

Keep your own entries outside the blocks. In `languages.toml`, a key below
the block would belong to the block's last table, so add new tables above
it. If a tool rewrites the init file, such as an Org configuration that
tangles it, run setup again afterwards.

`HOME` must be an absolute path without control bytes and at most 2048
bytes long. Setup ignores an XDG variable that is unset, empty, relative,
longer than 2048 bytes or contains a control byte, as the XDG base
directory specification requires for relative values.

## Remove what setup wrote

`lyr editor remove [--dry-run] [EDITOR...]` takes back exactly what setup
wrote and reports each change as `removed` or `updated`:

- It deletes a file only when its first line is setup's ownership line.
  Someone else's file, a symbolic link or an unreadable file at a target
  stays and is reported as `kept`.
- It cuts setup's block out of `languages.toml` or the Emacs init file and
  keeps every other byte. A block at the end also takes the blank line that
  setup put before it, so a file that ended with LF gets its original
  bytes back. A file that held only the block is deleted.
- It removes the exact registry entry setup wrote, with the comma that
  joined it. An entry that the editor has rewritten is left to the editor's
  Extensions view and stops the run.
- A missing, repeated or misordered marker stops the run before any change,
  as in setup.
- It deletes only setup's own directories, such as `pack/lyren`, the Emacs
  `lyren` folder or `lyren.lyren-0.1.0`, and only when they are empty.

A second run prints `Nothing to remove.` The JetBrains bundle goes too, so
remove it from Settings, Editor, TextMate Bundles as well.

## Implementation

The driver delegates `lyr editor` to the `editor` program in its own
directory through the tool helper, which preserves the inherited
environment and the exit status. The packagers build that program from
[main.lyr](main.lyr) and the modules that it imports, on top of the
[record store](../build/native/records.lyr):

- [main.lyr](main.lyr) lists the editors and calls [setup.lyr](setup.lyr) or
  [remove.lyr](remove.lyr). [selection.lyr](selection.lyr) reads which editors
  a run is for.
- [plan.lyr](plan.lyr) plans every target, reports the conflicts and applies
  the plan. Setup and removal share these steps.
- [targets.lyr](targets.lyr) maps each selection bit to an editor family.
  Detection, setup and removal use the same mapping. Each VS Code fork carries
  its name and extension directory together. [vim.lyr](vim.lyr), [helix.lyr](helix.lyr),
  [emacs.lyr](emacs.lyr), [vscode.lyr](vscode.lyr),
  [jetbrains.lyr](jetbrains.lyr) and [sublime.lyr](sublime.lyr) know the
  directories of their editor and generate its text.
- [placement.lyr](placement.lyr) observes a target without following links and
  decides what setup and removal do with it. [block.lyr](block.lyr) decides for
  a block in a user's file and [registry.lyr](registry.lyr) for an entry in an
  extension registry. [verdict.lyr](verdict.lyr) lists the answers.
- [base.lyr](base.lyr) finds the directories from the environment,
  [system.lyr](system.lyr) says what stands at a path,
  [disk.lyr](disk.lyr) writes and deletes files with them,
  [text.lyr](text.lyr) writes text and [stop.lyr](stop.lyr) ends a run with a
  message.

The [native workspace fixture](../build/tests/workspace.lyr) runs two
programs that share the helpers in [editor.lyr](../build/tests/editor.lyr):
[editor_setup.lyr](../build/tests/editor_setup.lyr) with the setup cases, and
[editor_bundles.lyr](../build/tests/editor_bundles.lyr) with
[editor_remove.lyr](../build/tests/editor_remove.lyr) for the bundle and
removal cases. Both run against the packaged `lyr` in private homes below
their work directory. Each case starts `lyr` through `env -i` with
an explicit `HOME`, compares the exit status and both streams, and reads
the files on disk. It covers detection, dry runs, creation, a second run,
an edited generated file, a user's file, a symbolic link, XDG directories,
missing and relative `HOME`, a broken manifest in the working directory,
`--ai`, a Helix block appended to and replaced inside a user's file, an
incomplete block, a user's own Lyren server, the commands for `lyr dap`, Emacs with `~/.emacs` and
with only `$XDG_CONFIG_HOME/emacs`, and VS Code and Cursor registries with
and without entries, a missing registry, another `lyren.lyren`, a
registry that is not an array, one written again after a changed manifest,
Sublime Text with both directory layouts,
the JetBrains bundle, and removal: a dry run, byte-identical user files
afterwards, pruned directories, a second run, a kept user file and an
incomplete block. [editor_matcher.lyr](../build/tests/editor_matcher.lyr)
runs as a program of its own and holds `lyr check` to the first line that
`$lyren` reads.
