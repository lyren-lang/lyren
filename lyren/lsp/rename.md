# Rename a local

In a document of the full dialect, place the cursor on a parameter, a simple
local binding or a use of either. Invoke the editor's rename command. The
[server](README.md) returns all edits in the open document together. The editor
applies them. No request writes a file or changes the server's copy of it.

```lyren
let f :=
  | x -> (let x := x; x)
```

Renaming the parameter to `first` changes the parameter and the initializer.
Renaming the final `x` to `last` changes the local declaration and the final
use. In either case, the other binding keeps its name.

## Limits

- The [prepare request](https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/#textDocument_prepareRename)
  gives the UTF-16 range under the cursor or null. The server needs a complete
  tree and a direct name in a pattern, optionally with a type. It declines
  top-level declarations, imports, field labels and names whose uses it cannot
  account for. A pattern spelled like an import is declined too, as it may be
  a constructor of that module. S0 and configurations have no such tree.
- Choose a fresh identifier of 1 to 256 UTF-8 bytes. The server declines
  a spelling that already names something else, even in an unrelated scope.
  The comparison uses the parser's normalized identity. The new text uses the
  spelling supplied by the client.
- A [rename request](https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/#textDocument_rename)
  returns a workspace edit for one URI. The proposed source must fit the
  parser. A rename with more than 4,096 occurrences fails as a whole.

## Verification

The [router](next.lyr) sends B for preparation or Y for rename. Both carry
the request ID and cursor as for definition. Y adds a tab, the decimal byte
count of the new name, a tab, the decoded name and the JSON-encoded URI.
The count keeps invalid input such as a tab inside the name unambiguous.

The [host](native/render.lyr) first sends the Y packet with request byte M
and the original tree to [the name filter](rename.lyr). It receives a
length-prefixed replacement document, then one row per edit in source order.
Each row contains four little-endian u32 values giving the new byte offset
and the original line, start column and end column.

The host parses that document privately. It sends Y with the original packet,
the rows as another packet, and the fresh tree. The filter resolves names again.
Every new occurrence must cover the requested spelling and refer to the
intended binder. The count must agree too, since an extra reference could
mean the rename captured a previously unrelated name. The server retains the
original tree until the editor sends a change.

See the [native client tests](../../tests/compiler/lsp/renames.lyr) for
shadowing, Unicode identity, refused edits and the limit.
