# Coda stage contracts

[Contents](README.md) · [Scenarios](../tests/README.md)

Choose the format first. The tools read and write one of them, Wire v2.

| Format | Where | Status |
| --- | --- | --- |
| Wire v0 | Removed scalar format (`wire.lr`, `verify.lr`, `native/session.md`) | History. Removed at `21b7b071` |
| Wire v1 | JSON modules with `"version":1` | History. Removed in December 2026 with [phase 5](roadmap.md#4-phased-migration-plan) |
| Profiles F0, P2, F1, Flat F3, M2 | [Extension contracts](extensions.md) | Settled. Requirements for each reader |
| Coda Wire alpha | The [pages of this directory](README.md#status) | A proposal, apart from what the extension contracts settle ([ADR-069](decisions.md#adr-069)) |
| Wire v2 | [Binary format](wire-v2-binary.md) (`.cw`), [text dump](wire-v2-text.md) (`.coda`), and [roadmap](roadmap.md) | Approved ([ADR-084](decisions.md#adr-084)). In use on `main`, where the tools [read and write a part](../../graph/wire.md). Canonical `.cw` for tool pipes and artifacts with 1:1 `.coda` dump. The [execution rules](semantics.md), the [suite](../../../tests/compiler/coda/graph/README.md) and the [optimization plan](../../optimizations.md) belong to it |

- The verifier, interpreter, Wasm compiler, optimizer and machine path of upstream have
  separate contracts. If a compiler does not support a module, the module can still be
  valid.
- A trap and *exhausted* are different ends of a run.
- “Accepted” in a decision describes the proposal. A form becomes part of Coda only by
  [project review](../../../.github/CONTRIBUTING.md#roles-and-review).
- Where a proposed page differs from the [extension contracts](extensions.md), the
  contracts win.
- Text that starts with `module @name`, and strings such as `coda.v1.core`, come from
  the [old chapters][old]. No tool reads them.

[old]: https://github.com/ubugeeei-prod/lyren/tree/683260f6e/coda/.x/spec
