# Worlds of a source

What [World mode](README.md#world-mode) of `next_coda` puts into a module for a component.
[world.lyr](world.lyr) writes the world of the source, and
[world_border.lyr](world_border.lyr) builds the functions around those that need one.

- A `{pub}` declaration of the final module is offered if WIT has its types: `bool`, `u8` to
  `u64`, `i8` to `i64`, `f32`, `f64`, `string`, and `str` as an input. `u33` to `u53` and
  `i33` to `i53` are `f64` in the world, so that a caller in JavaScript gets
  [no `BigInt`](../build/next.md#components) for them. A name with an upper case letter, a
  word that starts with a digit, or one of this filter's own prefixes is not offered.
- An offered function whose name is a word of `api.wit` is a root. The filter lowers a
  function only if a root reaches it, so neither a text nor an unsupported form of another
  function comes into the way. If there is no root, there is no module.
- A function with a string gets a function around it, since a `string` is one address here
  and two words in the Canonical ABI. `cabi_realloc` makes room for the inputs.
- So does a function with an integer that is an `f64` in the world. It changes such an input
  with `to_u` or `to_s` and the result with `from_u` or `from_s`. A `check` compares the
  float with what the integer gives back, so a fraction traps, and another one keeps the
  value inside its type. `to_u` and `to_s` themselves trap for a NaN and an infinity.
- Each `cabi_post_NAME` sets the cursor of the memory back and clears what the call used.
  This is sound because a constant makes its value again at each use. Only a lent array
  stays in static memory. One that would keep the address of a block, as of a text that
  a call joins, is refused here, so no address outlives a call.

[`lyr build --world`](../cli/world.lyr) asks for it. A component takes
[as many bytes](../../coda/graph/wire.md#constants-in-webassembly) from either format.

[Suite 84](../../tests/compiler/coda/api/README.md) holds this mode to modules of sources
that have nothing but what a world needs.
