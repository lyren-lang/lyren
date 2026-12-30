# Specification index

Find a design rule by subject. Some rules describe work in progress. For supported examples begin with the [S0 quick reference](/learn/s0/) or [Syntax and clauses](/learn/syntax/), then compare the implementation with its contract.

## Source and evaluation {#source}

[00 · Lyren design notes](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/00-design.md)

[01 · Development profiles](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/01-profile.md)

[02 · Source, binding and evaluation](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/02-language.md)

[03 · Source profile 1](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/03-syntax.md)

[04 · Typed clauses and uniform definitions](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/04-typed-clauses.md)

[05 · Clause boundaries and bitwise OR](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/05-bars.md)

[06 · Pure guards](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/06-guards.md)

[07 · Construction and derived defaults](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/07-defaults.md)

[08 · Recursive groups and productivity](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/08-recursion.md)


## Types and proofs {#proof}

[09 · Elaboration, computation and proof](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/09-types.md)

[10 · Elaboration and checked evidence](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/10-elaboration.md)

[11 · Universe schemas and conversion](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/11-levels.md)

[12 · Checking, computation and evidence](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md)

[13 · Independent proof solver](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/13-solver.md)


## Values and interfaces {#values}

[14 · Numbers and text](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/14-data.md)

[15 · Numeric profile 1](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/15-numeric.md)

[16 · Integer division](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/16-division.md)

[17 · Modules and library contracts](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/17-library.md)

[18 · Modules, layout and access](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/18-interfaces.md)

[19 · Library profile 1](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/19-services.md)

[20 · Standard library operation index](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/20-std-crosswalk.md)


## Ownership and memory {#memory}

[21 · Effects, resources and concurrency](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/21-resources.md)

[22 · Memory model 1](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/22-memory.md)

[23 · Addresses and access authority](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/23-provenance.md)

[24 · Validity, layout and optimization 1](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/24-layout.md)

[25 · Construction in place](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/25-placement.md)

[26 · Partial moves and destruction](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/26-destruction.md)

[27 · Checked transport of owned values](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/27-transport.md)


## Effects and execution {#effects}

[28 · Computations and retained state](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/28-computation.md)

[29 · Structured concurrency profile 1](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/29-concurrency.md)

[30 · Checked execution and the built-in interpreter](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md)

[31 · Resource contracts and cost queries](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/31-cost.md)


## Building and linking {#tools}

[32 · Implementation and compatibility](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/32-toolchain.md)

[33 · Self-hosted builds](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/33-build.md)

[34 · Development artifacts and incremental reuse](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/34-artifacts.md)

[35 · External boundaries, profile 1](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/35-abi.md)

[36 · Foreign interoperability and freestanding systems](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/36-freestanding.md)


## Decisions and open questions {#decisions}

[37 · Design decisions](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/37-decisions.md)

[38 · Rule concordance](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/38-rules.md)

[39 · Decision queue](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/39-open.md)


## Reflection and libraries {#libraries}

[40 · Reflection and generated terms](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/40-reflection.md)

[41 · Formal judgments and evidence](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/41-semantics.md)

[42 · Deterministic inference and exported overloads](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/42-inference.md)

[43 · Standard operation families](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/43-operations.md)

[44 · Resolution and distribution](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/44-packages.md)

[45 · Inspection, debugging and profiling](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/45-inspection.md)

[46 · Standard library evidence and derived operations](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/46-library-laws.md)

[47 · Glued types](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/47-glued-types.md)
