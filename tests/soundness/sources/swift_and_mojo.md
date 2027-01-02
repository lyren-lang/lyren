# Ownership in Swift and Mojo

What broke the ownership of Swift and Mojo, by mechanism, and what each means here. Both
languages got it in the last two years. Read on 2 January 2027:

| Source | Read |
| --- | --- |
| `swiftlang/swift` | 404 issues that a search for words of ownership finds: titles, and the beginning of 25 texts |
| `modular/modular` | 317 issues about Mojo from the same kind of search: titles, and the beginning of 15 texts |
| [A formal semantics of Mojo 1.2](https://arxiv.org/abs/2612.39998) | The sections on the proof, the tests against the compiler and what they found |

Not read: the discussions, the repairs, the code of both compilers and the proof itself.
Many titles name a crash of the compiler or a valid program that is refused. Those
are not here. The holes of Swift in its types stand in
[ocaml_and_scala.md](ocaml_and_scala.md).

The names are files of [ownership](../ownership). A name that has a twin stands for both.

## A loan outlives what it shows

| Mechanism | There | Here |
| --- | --- | --- |
| A closure replaces the list that it captured while an element is lent | modular/modular#7551 | Rejected: `element_in_closure_written`, `callback_pushes_around` |
| A list grows or gets a new value while a span, an iterator or an element of it lives | modular/modular#6846, modular/modular#4839, modular/modular#3682 | Refused: `inner_vec_viewed_while_grown`, `assigned_owner_under_view` |
| A callback keeps its loan in a variable around it, and fails right after | swiftlang/swift#93665 | Rejected: `callback_fails_after_store`. The failure is a way out like any other |
| The loan is lost when it goes into an option | swiftlang/swift#93413 | Rejected: `callback_fails_after_store` keeps it in one |
| The loan comes from a parameter of any type, so nobody sees that it holds the owner | swiftlang/swift#93956 | Rejected: `loan_through_generic` |
| A helper replaces a loan on one path only, and the old owner counts as free | swiftlang/swift#85886 | Unsupported. Such a place would have to hold both loans |
| The owner is consumed while its field is lent | swiftlang/swift#94925, swiftlang/swift#95718 | Rejected: `field_lent_then_record_consumed` |
| A property of a temporary is read after the temporary has ended | swiftlang/swift#94721 | Checked by the values of `field_lent_then_record_consumed_twin`. Each owner has a place until its last loan ends |

## One owner is used twice

| Mechanism | There | Here |
| --- | --- | --- |
| A pattern takes the payload out of a value without a name, and the value still ends it | modular/modular#7418 | Rejected: `payload_of_call_twice`. `destructor_payload_of_call` counts the ends |
| An optional chain copies what does not copy, or ends it twice | swiftlang/swift#70634, swiftlang/swift#93791 | Rejected: `option_mapped_twice` |
| One branch consumes a value, and the other one finds it ended | swiftlang/swift#93239 | Rejected behind the match: `one_branch_consumes`. Its twin runs both arms |
| A closure that may run later holds a value that the function consumes | swiftlang/swift#83282 | Rejected: `opened_in_task_and_here` |

## Two writers, or a writer beside a reader

| Mechanism | There | Here |
| --- | --- | --- |
| A nested function gets a variable exclusively that it also captured | swiftlang/swift#94154 | Rejected: `closure_takes_what_it_reads` |
| Two parameters that may show anything get one variable | modular/modular#3627 | Rejected: `writer_given_twice`. No region stands for any place |
| A write through a loan that a function gave back is lost by the optimizer | swiftlang/swift#94606 | `returned_writer_beside_twin` reads what was written |

## Tasks

| Mechanism | There | Here |
| --- | --- | --- |
| The owner changes while a call that it was lent to waits | swiftlang/swift#95425 | Rejected: `lent_while_waiting` |
| Another task replaces a list while a span of it lives | swiftlang/swift#89904 | Rejected by the same rule |
| The content of a mutex leaves it, and two tasks share it | swiftlang/swift#93959, swiftlang/swift#80489 | Refused: `mutex_guard_copied`. A mutex around an owner is not supported |

## What the end of a value depends on

Mojo ends a value right after its last use, and not at the end of its scope. Three of the
mechanisms come from there, and Lyren has none of them by its rule that an owner lives to
the [end of its scope](../../../lyren/.x/spec/26-destruction.md):

| Mechanism | There | Here |
| --- | --- | --- |
| A pointer does not count as a use, so its list ends too early | modular/modular#3226, modular/modular#3710 | Absent. A raw pointer keeps nothing alive here either, but its owner ends with the scope |
| A capture does not count as a use | modular/modular#1257, modular/modular#4797, modular/modular#6492 | Absent for the same reason. A capture is a loan or a move |
| Each field of a value in its destructor ends after its own last use | the semantics, section 7 | Absent. Fields end [after the destructor](../../../lyren/.x/spec/26-destruction.md) |

The proof of the semantics found holes in its own checker. Two of them are good questions
for each rule of this one: is a place still in use while a later argument is evaluated
(`argument_moves_receiver`), and what does a loan show that a call gave back
(`returned_writer_beside`)?
