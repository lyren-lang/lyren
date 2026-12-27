# One name in several spellings

Chapter 3 compares names in [NFC](../.x/spec/03-syntax.md#tokens-and-source-spans), and
R228 says so: `é` is one name whether it is one scalar or an `e` with a combining accent.
[one_name.lyr](../../tests/next/rules/syntax/one_name.lyr) binds it one way and uses it
the other way.

The readers of a tree compare names by their bytes and have no tables of Unicode. So the
parse filter numbers the names that need it, in the unit that all its modules make:

1. The filter looks for a combining mark in the source. A unit without one has each name
   in one spelling, since no letter of a name stands for another one alone. For such a
   unit nothing else happens.
2. [names_alike.lyr](names_alike.lyr) takes the letters and marks of each name outside
   ASCII apart with the table of [composed.lyr](../syntax/composed.lyr) and puts the marks
   of a letter in the order of their classes. Two names are one if this is the same.
3. A name with several spellings in the unit gets a number, and each node of the name
   keeps it above the 17 bits of its end. `node_end` leaves it out.
4. `spelled_same` in [arena.lyr](../syntax/arena.lyr) compares the bytes of two names and
   then their numbers. `spelled_sum` gives both spellings one place in a table.

The source keeps its bytes, so a message, a hover and an edit show the name as it is
written there. The filter also gives names to nodes that it makes itself. Such a node gets
the number of a name of the source only if it covers this name and no more.

The table holds the letters that [names.lyr](../syntax/names.lyr) accepts.
[composed.lyr](../../tests/compiler/syntax/composed.lyr) of the syntax tests compares them
and the order of all pairs of marks with the tables of
[std](../std/text/unicode/normal.lyr).

Three places still tell the spellings apart: the name of a precedence group, the editor
where it looks for the uses of a name in other files, and an import where it looks for the
file of a module.
