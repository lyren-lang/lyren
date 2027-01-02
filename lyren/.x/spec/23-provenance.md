# Addresses and access authority

[22 · Memory model 1](22-memory.md) · [Contents](README.md) · [24 · Validity, layout and optimization 1](24-layout.md)

**Lyren design.** An address identifies a numeric location in a
target address space. A pointer with an origin also identifies an
allocation or mapping, its permitted range and the permissions inherited
from that origin. This information is semantic. No global lookup table,
extra pointer word or runtime tag is required by default.

## One derivation rule

Lyren exposes three checked operations in `env.std.ptr`.
For a pointer `p` to a four-byte `u32` at address 4096 with eight bytes
remaining, each expression derives a pointer at 4100.

```lyren
let env.std.ptr.(address, offset, with_address, map_address)

let next     := offset p 1

let absolute := with_address p 4100

let mapped   := map_address p (| a -> a + 4)
```

- `with_address p a` selects an absolute byte address in the target
  address space of `p`. Check the original bounds, including one-past.
  A refusal yields no pointer.
- `offset p n` moves by elements of the pointee type. Infer the stride
  from its target layout. Check the scaled displacement and address
  addition before narrowing. Refuse overflow even if wrapping would
  return to the original range. Apply the same absolute-address rule.
- `map_address p f` evaluates the arguments once in ordinary call order.
  Apply `f` once to `address p`, then use `with_address` on the same
  origin and the returned number. Preserve callback effects and failure.
  Refusal after the call neither retries it nor rolls back its effects.

The three operations share the checked derivation result. Discharge
proved checks statically. Specializing a known transform requires no
closure allocation or indirect call. Keep any observable effects even
when the final address or refusal is known at compile time.

Extracting an address grants no access. Deriving a pointer at an address
uses one explicit origin. The origin can be a pointer, a scoped foreign
loan or a platform mapping. Preserve its allocation identity, address
space, lifetime, bounds and permissions. Narrowing is allowed. Never
widen a subobject loan to its parent or recover write permission from
a shared view. The integer alone cannot choose the origin.

For an access of positive width, check the entire byte range without
wrapping, alignment, liveness, initialization for reads, representation
validity and alias permissions. A one-past address can serve as an end
marker but cannot be dereferenced. A zero-byte range may end at that
marker and still requires a live origin for a typed view. A raw empty
buffer descriptor alone does not establish a typed reference. Explicit
unaligned scalar operations relax alignment only. They cannot produce a
misaligned reference. Typed offsets scale by element size.

A checked derivation must prove or check its range. Pointer formation
alone proves no later access valid. A raw integer cast can describe an
address but cannot grant dereference authority even inside unsafe.
Unchecked operations require an explicit unsafe boundary and a valid
external justification. A failed static proof alone does not prove an
access invalid. Keep known violations distinct from unproved obligations.

A [raw foreign result](35-abi.md#raw-pointer-results) may carry an address
alone. It can be observed or passed back under the peer's contract. All
three checked derivations require an origin, even for displacement zero.
A null pointer provides none. A nonnull pointer of declared extent zero
names only its end marker. As for any [precondition](30-execution.md#operation-preconditions),
reject a known violation and use `fail bounds` for a failed dynamic check.
A transform passed to `map_address` still runs before the dynamic check.

To recover a position returned as a number, keep the original loan live.
For example, given `p := ptr.from_ref x` and a returned address `a`,
`ptr.with_address p a` uses the bounds and permissions of `x`. Neither
the number nor a raw pointer at that address can extend the loan.

## Loans carried by values

A shared reference names the place lent to it. Copying the reference,
packing it in a value, binding it in a pattern and passing or returning it
preserve that place and its access limits. A borrow of the slot holding
the reference instead names the slot. Ending the slot cannot invalidate
an extracted reference to a still-live independent place. Keeping the
slot alive cannot extend the lifetime of its referent.

Thus `ptr.from_ref` on a reference extracted from a tuple argument
can give a pointer into the caller's storage. Its validity after return
depends on the original place and permissions. A pointer into the
callee's own argument storage cannot be used to read it after return.
Repeated loans of the same live field with no intervening relocation
give the same observed address, even across separate calls. They can
have different lifetimes. Each execution path must preserve these
observations, even when it elides the aggregate or inlines the call.

See [reads after extraction](../tests/ownership/pointers/reads.lyr)
and [loan flow through writes](26-destruction.md#shared-loans-in-local-storage).

## Pointer signatures

A is the unsigned word of the pointer's target address space and D its
signed counterpart of the same width. In the default space use
`uint env.target.address_bits` and `int env.target.address_bits`.
P stands for exactly the same `ptr t` or `ptr_mut t` throughout a row.

| env.std.ptr | Signature |
| --- | --- |
| address | `P -> A / address_observation` |
| offset | `P -> D -> P / fail bounds` |
| with_address | `P -> A -> P / fail bounds` |
| map_address | `P -> (A -> A / e) -> P / address_observation, e, fail bounds` |
| as_const | `ptr_mut t -> ptr t` |
| read, read_unaligned | `ptr t -> t / unsafe` |
| write, write_unaligned | `ptr_mut t -> t -> () / unsafe` |

Use the [normal precondition rule](30-execution.md#operation-preconditions)
for checked derivation. Negative distances are valid. Compute in mathematical
integers. Include zero displacement and the end marker. Reading an address
observes this run's placement, never a portable constant. Record the
observation for replay. A numeric address cannot enter conversion or a
persistent key as identity. The address observation is a runtime effect,
even inside an unsafe block. A checked relative offset exposes no address.

Conversion to shared permission is explicit and irreversible. A mutable
pointer cannot write through an overlapping live loan. Reads require
copying values. Writes require a valid writable slot and cannot abandon
a live owner's duty. Use a checked exclusive place and replace to take an
owner while leaving a replacement. A raw address alone cannot transfer
that duty. Unaligned variants take copying scalars only and relax only
alignment. No unsafe operation waives validity or lifetime requirements.

### Device access

`env.std.volatile.read : ptr t -> t / unsafe` and
`env.std.volatile.write : ptr_mut t -> t -> () / unsafe` require a live
register mapping. Platform code supplies `mapping t` from a board
resource or trusted import with region, base, byte extent, alignment,
integer width, direction and bus order. `mapping.read_port` and
`mapping.write_port` take that mapping and a byte offset, check the
complete register under the requested permission and return the
corresponding scoped pointer or `fail bounds`. Missing permission or
unsupported width rejects construction. No integer constructor exists.

Require one naturally aligned target transaction of the declared width.
Preserve each operation once in source order, including unused reads.
Forbid splitting, combining, widening, speculation and substitution by
RAM operations. Device barriers follow the device contract. A backend
without a matching transaction must refuse the program.

## Three sources

- For tagged values, extract the address, manipulate its bits, then
  restore a valid address with the original live pointer. Tag arithmetic
  creates no new loan. Equal addresses do not imply equal permissions.
- For integer-only foreign calls, retain an explicit scoped loan and use
  it as the origin when a number returns. A returned number is untrusted.
  Validate the selected range and foreign contract. Retaining a loan
  prevents conflicting use. For asynchronous callbacks retain the owner
  and the loan until callbacks are quiescent, or use a checked registration
  with generation tracking. A stale callback must not match a new loan.
  If a foreign API returns fresh storage, its trusted import contract must
  establish an origin and the matching release duty.
- For MMIO, platform code establishes a mapping from a verified device
  contract or an explicit trusted platform boundary. Derive only permitted
  registers within that mapping. Respect width, access direction, target
  address space and device ordering. Volatile access alone grants no
  permission, atomicity or synchronization. An ordinary RAM pointer with
  the same numeric address cannot substitute for a mapping.

Free, reset, unmap and replacement allocation invalidate old origins,
even when the address is reused. Reborrowing cannot revive them. The
optimizer must preserve these distinctions across integer round trips,
inlining and separate compilation. A successful round trip through a live
origin needs no global exposure or registry search.

[Cases](../tests/provenance.jsonl) describe abstract access judgments.
Use an aligned eight-byte initialized RAM allocation with a live exclusive
loan unless a row overrides it. Offsets are bytes. Treat denied cases as
negative model checks, never perform an invalid native access. A dynamic
checked operation must refuse an invalid request before access. Unchecked
caller obligations do not imply a runtime trap.

[Suite 40](../../../tests/compiler/provenance/) replays the
[S0 programs](../tests/provenance/). Its [typed case](../tests/provenance/typed.lyr)
uses an explicit stride and a specialized transform. Generic callback
execution remains a Lyren obligation. Test an effectful transform
with a counter on both success and refusal. Each must increment once.
A failing transform must propagate its failure before derivation.
