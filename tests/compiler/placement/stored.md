# Programs of functions in places

The [value programs](values.md) of what the generator's guide says about [function
values in a place](../../../lyren/generate/stored.md), and what the checker and the
evaluator say of them.

| Program | Shows | Observed |
| --- | --- | --- |
| stored_sum | A sum holds functions, one with a captured number, and gives them back. | `value (11, 12, 6, 10, 5)` |
| stored_record | A table of passes, each a name and a function. | `value ("mul", 15)` |
| stored_array | Ten functions, each `add` with one argument. | `value (31, 112)` |
| stored_list | A generic fold applies a list of functions, and `map` calls each of another. | `heap+N` six times, then `value (20, 19)` |
| stored_lent | Functions that read a box go through a sum, two names and a tuple. | Each of the two boxes once, `heap-9 heap-7`, then `value 9` |
| stored_loan | A loan of the sum calls its function twice. | `value 11` |
| stored_tagged | An option, a result and a tuple hold functions of other types, one of them generic. | `value (3, 0, 5000000001, 6, "six")` |
| stored_arrows | Two arrows in one sum. | `value ((12, ""), (0, "a"))` |
| stored_letters | The arrow in `holder (a -> b)` tells `a` and `b`. | `value (5, 9, 7)` |
| stored_recursion | A function puts itself in a sum and calls it from there. | `value 10` |
| stored_owned | Functions there give an option and a pair that own boxes. | Each of the three boxes once, `heap+N heap-N`, then `value (2, 6)` |
| stored_owners | Functions there take a box, and one gives it back. | `heap+3 heap-3 heap+4 heap-4`, then `value (5, 5)` |
| stored_effects | Making the value logs nothing, each call does. | `log made`, `log called` twice, then `value 3` |
| stored_failure | The function there fails while main holds two boxes. | `heap-9 heap-7`, then `fail 8` |
| stored_arms | The arms of a match give a place two functions. | `value (9, 35)` |
| stored_alias | A function in `left` gives `right` through an alias, and one in `right` gives `option left`. | `value 7` |
| stored_alias_back | The same with `right` first and an alias of an alias. | `value 7` |
| stored_again | Another clause takes its box, so the unit is lowered twice. | `heap+7 heap-7`, then `value (4, 15, 7, 101)` |
| stored_wide | The function holds four words. | `value 11` |
| stored_wider | Records keep one that holds five words, a call with four of five arguments and one that holds nothing. | `value (16, 17, 9)` |
| stored_widest | The function holds eight locals. | `value 37` |
| stored_shadow | A function whose inputs and locals have names that main binds too. | `value 21` |
| stored_named | A name stands for the function in an option. Another one holds more and is in no place. | `value 39` |
| stored_long | Two locals take four words. | `value 4` |
| stored_partial | A call of a local function with three of its four arguments, where the function holds three locals. | `value 76547` |
| stored_words | The function holds a tuple, a text and numbers of 64 bits. | `log abc`, `log 9000000000 8000000000`, then `value 75321` |
| stored_views | A function holds a `str`, a `bytes` and a byte literal, two words each. | `value ("abc", bytes "ab", bytes "cde", 4)` |
| stored_takes | Functions there take an option, a pair and a vec that own something. One hands a box on. | Each of the three boxes and the vec once, then `value (1, 2, 1)` |
| stored_typed | The function holds an input, a record, an option and what a call gave. | `value 5000000131` |
| lacking_record, lacking_record_later | A generic record that another one holds has a function that takes the loan of a pair with an owner. The one that lacks something comes first, then last. | unsupported field at the input |
| lacking_sum, lacking_sum_later | The same for a generic sum with a function that takes a cell. | unsupported field at the input |
| lacking_end | Each instance of a generic sum in a payload needs a larger one. | limit 5 at the payload |
| lacking_field | A generic record in a payload has a slice. | unsupported field at its label |
| lacking_destructor | A record with a destructor goes into a vec, which ends its elements by their type. | unsupported expression at the record |
| stored_untold | Two locals of two words each come out of a call that writes no result. | unsupported expression at the function |
| stored_inside | A function holds another place with a function. | unsupported expression at the function |
| stored_short | Too few arguments for the function there. | unsupported input at the call |
| stored_shown | main gives a function. | unsupported result at `main` |
| stored_once | The function takes a captured box. | unsupported expression at the function |
| stored_many | 129 functions in places. | `value 8385` |
| stored_moves | A tuple keeps functions that take captured boxes. One runs, the scope ends the rest. | `heap-7 heap-3 heap-8 heap-9`, then `value 8` |
| stored_moves_failure | The last part of such a tuple fails. | `heap-9 heap-7`, then `fail 8` |
| stored_moves_arrays | The function there takes a captured array and copies at each use. | unsupported expression at the function |
| stored_moves_lent | A function out of a loan of the tuple gets another name. | unsupported expression at that use |
| stored_nested | A record, an option and arms hold clauses that give another clause at once. | `value (112, 21, 15, 8)` |
| stored_steps | The clause runs a step before it gives another one. | unsupported expression at the function |
| stored_beside_request | Functions out of an option and a pair where a handler answers a request. | `value 16` |
| chosen_arms | Arms of a match that give different functions, also in an arm, and a call that takes one. | `value ([8, 6, 5, 11, 10], 7, 10)` |
| chosen_turn | A function that calls itself 50,000 times gives one of two, and a loop chooses in each turn. | `value (32, 6, 19501)` |
| chosen_call | An arm that ends with a call gives an option a function. | `value (13, 11)` |
| chosen_events | Choosing runs nothing. The calls ask the provider around them, and the last one fails. | `log chosen`, `r+7`, then the events of each call and `fail oom` |
| chosen_owner | One of the functions takes a captured box. | unsupported expression at that function |
| chosen_payload | The functions hold what the patterns of their arms take out, two words each. | `value (43, (10, 61), (17, 10), (1, 11), (7, 2, 1), ("b", "none"))` |
| chosen_open | The first arm gives a function with a type parameter. | unsupported instance at that arm |
| stored_other | A function of a text for an arrow from a number. | unsupported expression at the function |

The checker rejects stored_other as a type error at the function, and accepts the
others but seven. It reads no alias of a sum, so stored_alias is unsupported `recursion`
at `r` and stored_alias_back at `q`. It leaves the captures of stored_effects, stored_failure, stored_lent
and stored_sum unsupported `generic`, and `let last := passes[1]` of stored_record, which
takes a record with a text out of the array, unsupported `expression`. For those that
pass the evaluator gives the same values and drops, but it runs neither the calls with
too few arguments of stored_wider and stored_partial nor the name in stored_named. It
gives 10 for stored_inside, 32 for stored_short, 4 for stored_untold, 14 for
stored_moves_arrays, 5 for stored_moves_lent, 24 for stored_steps, 6 for stored_once, 2
for chosen_owner and 1 for chosen_open.
