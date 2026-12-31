# Galois theory

Compute the minimal polynomial of √2 + √3 by following the four ways to move its roots. Then change a single digit and watch the degree drop.

:::hint Can you flip just the sign of √6?
An automorphism preserves multiplication. Write √6 as a product before choosing signs.
:::

The separate S0 project computes fixed fields for every subgroup.
[Open the project](https://github.com/lyren-lang/lyren/tree/main/lyren/examples/galois)

```lyren
let env.core.(
  array.(slice),
  bool.(bool, decide_bool, false, true),
  effect.(fail, log),
  failure.(oom),
  mem.(alloc),
  num.(i32, u8, u32),
  option.(none, option, some),
  text.(bytes, str, string),
)

let env.std.(io.(print, println), text)

let element := (
  | q (i32, i32, i32, i32)
)

let main :=
  | () -> (
    let input := "0110\n";
    let line  := match text.cut "\n" input with
      | some (first, _) -> first
      | none            -> input;
    read (str.bytes line)
  )

let read : bytes -> () / log, alloc, fail oom :=
  | data when slice.len data = 4 -> (
    match (digit data[0], digit data[1], digit data[2], digit data[3]) with
      | (some a, some b, some c, some d) -> analyze (q (a, b, c, d))
      | _                                -> invalid ()
  )
  | _                            -> invalid ()

let digit : u8 -> option i32 :=
  | b when 48 ≤ b ∧ b < 58 -> some (i32 b - 48)
  | _                      -> none

let invalid : () -> () / log :=
  | () -> println "Expected four digits followed by LF or EOF."

let analyze : element -> () / log, alloc, fail oom :=
  | x -> (
    println "map   image in basis [1,r2,r3,r6]";
    let (degree, stable) := orbit x 4;
    println "degree ${degree} / stabilizer size ${stable}";
    print "minimal polynomial, leading first:";
    coefficients x degree 0
  )

// Count distinct images and maps fixing the input independently.
let orbit : element -> u32 -> (u32, u32) / log, alloc, fail oom :=
  | _ 0    -> (0, 0)
  | x left -> (
    let i := 4 - left;
    let y := image x i;
    let q (a, b, c, d) := y;
    let (mark, fixes) := match same x y with
      | true  -> ("  fixes input", u32 1)
      | false -> ("", u32 0);
    println "${signs i}    ${a} ${b} ${c} ${d}${mark}";
    let count := match fresh x i i with
      | true  -> u32 1
      | false -> u32 0;
    let (degree, stable) := orbit x (left - 1);
    (count + degree, fixes + stable)
  )

let signs : u32 -> string :=
  | 0 -> "++"
  | 1 -> "-+"
  | 2 -> "+-"
  | _ -> "--"

let coefficients : element -> u32 -> u32 -> () / log, alloc, fail oom :=
  | x left k -> (
    match coefficient x 4 k with
      | q (a, 0, 0, 0) -> print " ${a}"
      | _              -> print " NONRATIONAL";
    match left with
      | 0 -> println ""
      | _ -> coefficients x (left - 1) (k + 1)
  )

// Choose k distinct images to supply the constant terms of the factors.
let coefficient : element -> u32 -> u32 -> element :=
  | _ _ 0    -> q (1, 0, 0, 0)
  | _ 0 _    -> q (0, 0, 0, 0)
  | x left k -> (
    let i    := left - 1;
    let skip := coefficient x (left - 1) k;
    match fresh x i i with
      | false -> skip
      | true  -> (
        let rest := coefficient x (left - 1) (k - 1);
        subtract skip (multiply (image x i) rest)
      )
  )

let subtract : element -> element -> element :=
  | (q (a, b, c, d)) (q (e, f, g, h)) -> q (a - e, b - f, c - g, d - h)

let multiply : element -> element -> element :=
  | (q (a, b, c, d)) (q (e, f, g, h)) -> (
    let r := a * e + 2 * b * f + 3 * c * g + 6 * d * h;
    let s := a * f + b * e + 3 * c * h + 3 * d * g;
    let t := a * g + c * e + 2 * b * h + 2 * d * f;
    let u := a * h + d * e + b * g + c * f;
    q (r, s, t, u)
  )

// Compare this image with the n earlier ones before counting it.
let fresh : element -> u32 -> u32 -> bool :=
  | _ _ 0 -> true
  | x i n -> match same (image x i) (image x (n - 1)) with
    | true  -> false
    | false -> fresh x i (n - 1)

let same : element -> element -> bool :=
  | (q (a, b, c, d)) (q (e, f, g, h)) ->
    decide_bool ((a = e) ∧ (b = f) ∧ (c = g) ∧ (d = h))

let image : element -> u32 -> element :=
  | x 0                -> x
  | (q (a, b, c, d)) 1 -> q (a, 0 - b, c, 0 - d)
  | (q (a, b, c, d)) 2 -> q (a, b, 0 - c, 0 - d)
  | (q (a, b, c, d)) _ -> q (a, 0 - b, 0 - c, d)

```

:::play ex-galois
Open in Playground
:::

## Read a field element {#basis}

Edit `"0110\n"` in `main`. Use four decimal digits abcd on the first line. They denote a + b√2 + c√3 + d√6 in K = ℚ(√2, √3). The supplied 0110 has no rational or √6 component. The four coordinates are unique. If √3 were r + s√2 with rational r, s, squaring would give 2rs = 0 and hence require either 3 or 3/2 to be a rational square. Neither is. Adjoining each root therefore doubles the degree.

Try `"0110"` without a line feed. You get the same result. Both `"011"` and `"01100"` fail the length check, and `"01x0"` fails the digit check. Only the first line is read.

## Follow the orbit {#orbit}

An automorphism fixing ℚ must send each square root to a root of the same quadratic. The two signs determine the third by multiplication. Each choice preserves the multiplication table and is its own inverse. Composition multiplies signs componentwise, giving the Klein four-group. The two columns on the left record those signs.

```text
map   image in basis [1,r2,r3,r6]
++    0 1 1 0  fixes input
-+    0 -1 1 0
+-    0 1 -1 0
--    0 -1 -1 0
degree 4 / stabilizer size 1
minimal polynomial, leading first: 1 0 -10 0 1
```

## Multiply the distinct factors {#product}

The function `orbit` counts a map in the stabilizer when its image equals the input. It counts an image toward the degree only when `fresh` finds no equal image in an earlier row. Check that the two counts multiply to four.

For each new image y multiply by (T − y). The `coefficient` function chooses either T or −y at every step. To lower the power by k, choose exactly k negative terms. For 0110, pair opposite images first. Their squares are 5 + 2√6 and 5 − 2√6, giving (T² − 5)² − 24 = T⁴ − 10T² + 1.

Try `1111` to see nonzero coefficients at every power. Write the input as (1 + √2)(1 + √3). If you fix a = 1 + √2 or 1 − √2, the two choices of sign for √3 give a pair of roots with sum 2a and product −2a². Multiply the two factors T² − 2aT − 2a² to get T⁴ − 4T³ − 16T² − 8T + 4.

## Why the answer is minimal {#minimal}

Every group element permutes these factors. A coefficient fixed by both sign flips has only its rational coordinate. Conversely any rational polynomial vanishing at the input must vanish at every distinct image. Our monic product has exactly that degree. Skipping repeated images matters for elements in proper subfields.

## Check the arithmetic range {#limits}

The four coordinates are signed 32-bit integers. With digits at most 9, even the sum of the absolute values of the four terms is below 60. A coefficient has at most six products of at most four conjugates. Even 6 × 60⁴ fits in a signed 32-bit integer. A general number field would need its own bounds.

:::answer Predict the fixed field for 0001
Both ++ and -- fix √6. Their common fixed field is ℚ(√6), with basis 1 and √6. The two distinct roots give T² − 6. Compare 0100 and 0010 to find the other two quadratic subfields, then try 7000.
:::

:::sources
[Lyren · Arithmetic](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/14-data.md#arithmetic)
:::
