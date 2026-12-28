;; `run` of a command. The program says nothing about success beside its traps, so the
;; result is always 0, which the Canonical ABI reads as `ok`.
(module
  (import "p" "0" (func $main))
  (func (export "r") (result i32)
    (call $main)
    (i32.const 0)))
