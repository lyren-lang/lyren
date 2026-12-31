# Write four programs

Lyren is a functional language with ownership, effects and proofs. Work in
the directory you were given. Read this whole packet before starting.

Write one complete program in the full dialect for each task in order,
from `a.lyr` to `d.lyr`. Compute the requested results from the inputs.
Do not hard-code the answers. Write your own code. Do not copy a program
from a reference. Use the library if it helps. Use `log "text"` for one
output line. A final `value ...` line from the compiler does not count.

For each file write a complete first attempt. Run precisely these three
commands in order, substituting its letter for a. Work on one file at a time.
Fix errors using the feedback between calls. If the program already works,
confirm it unchanged. Keep the version used for the final call.

```sh
./lyr check a.lyr
./lyr exec a.lyr
./lyr exec a.lyr
```

The wrapper selects the full dialect and records every call. Use only this
compiler and the reference access specified below. No network, other tools
for solving the tasks, other directories, reading the wrappers or looking up
solutions. Use shell commands to write and edit your own files. Keep all
programs self-contained. They may compute and print, without other I/O.

Finish with at most 200 words explaining which programs ran and which
compiler messages helped least. Quote those messages with their actual cause.
