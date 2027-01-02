# Syntax and clauses

The bar `|` introduces a possible value in a sum, a clause in a function and an arm in a match. The declaration around the line decides which of these it is. Write the bar even when a function has only one clause or a match has only one arm.

## Declarations and signatures {#declarations}

Compare these declarations from [steps.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/steps.lyr).

```lyren
let coin := (
  | copper
  | silver
  | gold
)
```

```lyren
let env.core.num.(u32)

let worth : coin -> u32 :=
  | copper -> 1
  | silver -> 20
  | gold   -> 400
```

`let` introduces a name and `:=` introduces its definition. The first declaration defines a sum with three constructors. The second gives `worth` a signature after `:`. In the signature the arrow connects the input type to the result type. In a clause it separates the pattern from the expression to evaluate.

The signature tells the checker to interpret `gold` as a case of `coin` and check 400 as a `u32`. Keep that signature when using patterns. A standalone definition such as `let twice := | x -> x * 2` still lacks an input type in this checker. Supply a signature or annotate the binder as `(x : u32)`. See the [declaration rules](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/declarations.md).

## Application and sequence layout {#layout}

```lyren
let env.std.io.(println)

let main :=
  | () ->
    let total := worth gold + worth silver * 3
    println "a purse of ${total}"
    println (spoken total)
    total
```

Spaces apply a function to an argument. Read the sum as `(worth gold) + ((worth silver) * 3)`. The parentheses in `println (spoken total)` pass the result of one call to another. The two lines appear in order and the final expression supplies the value of the sequence.

A clause arrow or a definition sign at the end of a line can open a block. Align successive steps under the first. The [parser guide](https://github.com/lyren-lang/lyren/blob/main/lyren/syntax/README.md) shows the explicit spelling `(let x := 1; x + 1)`. A local binding needs a following step. End a block with the value you want its caller to receive.

## Patterns, guards and fallbacks {#patterns}

```lyren
let env.core.(num.(u8, u32), option.(none, option, some))

let in_month : u32 -> option u8 :=
  | m when m < 12 -> some days[m]
  | _             -> none
```

In [arrays.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/arrays.lyr), the first clause binds the input as `m` and tests `when m < 12`. Only that branch reads the array. For 11 the result is `some 31`. For 12 the guard fails and the wildcard `_` takes the input without naming it. The result is `none`.

Try moving the wildcard first. It would take even valid months. An earlier unconditional catch-all leaves no input for the later clause. Keep the specific cases first and check that the remaining cases really should share one answer.

## Match arms and payloads {#match}

```lyren
let env.core.option.(none, some)
let env.std.io.(println)

let main :=
  | () ->
    println "${in_some_month 9}"
    match in_month 1 with
      | some n -> n
      | none   -> 0
```

`match` selects a branch for the result of an expression. Here `in_month 1` produces `some 28`. The pattern `some n` introduces `n` for that arm alone. The `none` arm has no number to extract and supplies 0 itself. Both arms must agree on a result type, here `u8`. Returning `none` in the second arm would mix an option with the unwrapped number.

## Name lookup and shadowing {#scope}

`main` can refer to `worth` further down the unit. For a local, visibility begins after its initializer. In `let x := x;` the right side needs an outer `x`. With none in scope the name is unknown. A later local can shadow an earlier binding. The [lookup rules](https://github.com/lyren-lang/lyren/blob/main/lyren/elaborate/rules.md) prefer a local to a declaration and a declaration to a prelude name. A second top-level declaration of the same name is an error.

## S0, Lyren and dependent examples {#dialects}

The [S0 example](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/example.lyr) writes the chosen byte with `write` and spells the parameter type in each clause. The Lyren examples here use `lyr run --interpret` with the reference evaluator. For [levels.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/dependent/levels.lyr), `lyr check --dependent` checks a proof such as `let same : twice swap grid = grid := refl`. The [dependent transcript](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/dependent/transcript.txt) records silent success. There is no printed value to compare for that proof.

## Exercise — restore coverage {#coverage}

In [reject/steps.lyr](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/reject/steps.lyr), `worth` handles copper and silver. Would changing `main` to ask only for silver fix the error? What output should the original purse produce once repaired?

Coverage concerns every `coin`. The [transcript](https://github.com/lyren-lang/lyren/blob/main/lyren/compiler/examples/next/transcript.txt) names `gold` in N30 at the first clause. Restore `| gold -> 400`. The rejected file's short `main` now asks for 400. In the longer original, add three lots of 20 to obtain 460. The cases for 0 and 1 in `spoken` both miss, so the output is `a purse of 460`, `many` and `value 460`.
