# Worlds of a source

What [World mode](README.md#world-mode) of `next_coda` puts into a module for a component.
[world.lyr](world.lyr) writes the world of the source, and
[world_border.lyr](world_border.lyr) builds the functions around those that need one.

- A `{pub}` declaration of the final module is offered if its [types](#types) can cross and
  it has 16 inputs at most. `u33` to `u53` and `i33` to `i53` are `f64` in the world, so
  that a caller in JavaScript gets [no `BigInt`](../build/next.md#components) for them. A
  name with an upper case letter, a word that starts with a digit, or one of this filter's
  own prefixes is not offered.
- An operation without a body that names an effect of the host is a
  [function of the world](#functions-of-the-world).
- An offered function whose name is a word of `api.wit` is a root. The filter lowers a
  function only if a root reaches it, so neither a text nor an unsupported form of another
  function comes into the way. If there is no root, there is no module.
- A function whose values have the same words on both sides and that cannot fail is exported
  as it is. Any other one gets a function around it. More than 16 words of inputs, and a
  result of more than one word, go through the memory. `cabi_realloc` makes room for what
  a caller has there.
- So does a function with an integer that is an `f64` in the world. It changes such an input
  with `to_u` or `to_s` and the result with `from_u` or `from_s`. A `check` compares the
  float with what the integer gives back, so a fraction traps, and another one keeps the
  value inside its type. `to_u` and `to_s` themselves trap for a NaN and an infinity.
- Each `cabi_post_NAME` sets the cursor of the memory back and clears what the call used.
  This is sound because a constant makes its value again at each use. Only a lent array
  stays in static memory. One that would keep the address of a block, as of a text that
  a call joins, is refused here, so no address outlives a call.

## Types

[world_types.lyr](world_types.lyr) decides what can cross and has the words and the bytes of each
type, and [world_says.lyr](world_says.lyr) its text. [world_take.lyr](world_take.lyr) makes values of the source from those of a
caller, and [world_give.lyr](world_give.lyr) the other way round.

| Here | There | Inside, on the way in and out |
| --- | --- | --- |
| Numbers of 8, 16, 32 and 64 bits, `bool`, `char` | The same | As they are |
| `u33` to `u53`, `i33` to `i53` | `f64` | Changed and checked |
| `string`, `str` | `string` | A `string` keeps the block of `cabi_realloc`, and a `str` points into it |
| `slice t`, `vec t` | `list<t>` | A slice has the items of the caller. With the memory of a program a `vec` gets a buffer that its owner can give back |
| `option t` | `option<t>` | `none` can hide in the bytes of `t` inside |
| `result t e` | `result<t, e>` | `ok` has the tag 1 here and 0 there |
| `(a, b)`, `(x : a, y : b)`, records | `tuple<a, b>`, `record { x: a, y: b }` | The same fields in the same order |
| Sums | `enum`, `variant` | Each case has words of its own here, and there they share them |

- A list is copied only if its items have other bytes on the two sides, as texts and options
  do. What is no larger inside takes the place of the caller's items.
- A `()` is no type of WIT. As an input, a result or what a case holds it is left out.
- `str`, `slice t` and `ref t` can go in and can be a result, whose memory lives until the
  caller asks for the end. They cannot come from a function of the world.
- **A failure is the error of a `result`.** `u32 -> u32 / fail e` is
  `func(a: u32) -> result<u32, e>`. `oom` is not part of it: it ends the call with a trap, as
  a text of the caller without room does, and `attempt` catches it inside. A function
  with two other types of failure does not cross.
- A sum or a record that holds itself does not cross, since WIT has no such type, and
  neither does a name that is none of WIT. `flags` and resources have no form here.

Two products with the same labels and types are one type of Lyren, so the world of a source
has the fields in place of a name: `func(a: record { x: u32 })`.
[`compile_component`](../../coda/component/README.md#the-world-of-the-source) compares these
with the types that the user has given names.

## Functions of the world

```lyren
let env.core.(num.(u32), text.(str, string))

let tick : u32 -> u32 / io

let name_of : str -> string / io
```

These are `import tick: func(n: u32) -> u32;` and `import name-of: func(s: string) -> string;`.
The parser marks them as it does the [callbacks of JavaScript](../build/web/jspi.md), here with
its request `W`, and [world_ask.lyr](world_ask.lyr) lowers the call. Their row names one effect
of the host, which only says that the host can see the call. A function that nothing calls asks
the world for nothing.

- The places for many inputs and for a result lie in the frame. A list that changes its form
  gets a block, and all blocks of a call go back behind it. So does what the operation took as
  an owner, since the world has a copy.
- A call needs the memory of a program, as each request to a host does.

With `async` in its row the function is an `async func` of the world, which can take its time:

```lyren
let env.core.(num.(u32), task.(async, future, join), text.(string))

let fetch : string -> string / async, io

let {pub} both : string -> string -> (string, string) / async, io :=
  | a b -> (join (future (fetch a), future (fetch b))).await
```

The call comes back at once, with the result or with a task of the host. Then the task of the
program waits for that beside all its others, in the same [rounds](suspension.md) and in the
one `tcp_next` of the component, as it does for a connection. So two calls of two components
take as long as the slower one. The place of the result lies in the frame or in the state of
the task meanwhile, and the inputs stay until the call is over. Whoever gives up a call, as
`race` does, waits until the other side has ended it, and drops a result that came after all.

## Functions that wait

An export whose row has `async` can use all that waits in a
[command](command.md): `sleep`, files, connections, tasks beside each other and such functions
of the world. It is an `async func` there. `lyr` asks for `WPJ` then, and `WPJT` if tasks wait
beside each other: the memory of a program, with the host of a component and the first page
for it. The function around the export polls its state as `main` is polled.

- A component of Lyren answers one call after the other. The host holds a second one back
  until the first is over, so the memory belongs to one call.
- The Component Model tells such an export nothing of a caller that gives it up. It runs to
  its end, and the caller waits for that.
- A function that waits and has no `async` in the world is refused, since only an `async func`
  may hold its caller up.

## The memory of a program

With `W` a module has the memory of a library: a heap that only grows, no drops and a trap
without room. That makes the smallest components. But a handler, a scope of a provider and a
function value that can fail need more. With `WP` the functions are lowered as those of a
program, so `box`, `vec` and texts come from free lists, each owner is dropped and a request
without room fails with `oom`. The exports of the world take the place of `main`.

- The heap is that of a [command](command.md): up to 64 MiB, whose pages cost nothing until a
  call uses them, and no runs of pages.
- All of its state is in the [request header](requests.lyr). So `cabi_post_NAME` clears the
  header, and the next call finds the memory as the first one did, whatever a call left.
- A program says on the error output why it stops. A component has no stream that its world
  does not name, so it traps.
- A closure that leaves the frame of its maker makes `coda_lower` lower the module a second
  time. So it reads the text of the world once, in front of both.

[`lyr build --world`](../cli/world.lyr) asks for `W` first and for `WP` only after a refusal,
so a component that needs none of this stays as small. After a refusal of a recursion it asks
for `WPR`. `env.std.http` needs `WP`: [`answered`](../std/next/http/exchange.lyr) runs the
program under a handler, and `http.play` works in a component too.

## Size and tests

A component takes
[as many bytes](../../coda/graph/wire.md#constants-in-webassembly) from either format.

[Suite 84](../../tests/compiler/coda/api/README.md) holds this mode to modules of sources
that have nothing but what a world needs.
