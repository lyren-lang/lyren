;; What stands between sink.wat and a program that has a memory of its own: `p` puts a byte
;; into the page, `f` sends as many of them as the second input says, and `write` sends one.
;; A failure of `write` is a trap.
;;
;;   8192   the bytes
(module
  (import "x" "m" (memory 1))
  (import "y" "f" (func $send (param i32 i32 i32) (result i32)))
  (func (export "p") (param $at i32) (param $byte i32)
    (i32.store8 offset=8192 (local.get $at) (local.get $byte)))
  (func $flush (export "f") (param $stream i32) (param $count i32) (result i32)
    (call $send (local.get $stream) (i32.const 8192) (local.get $count)))
  (func (export "w") (param $byte i32)
    (i32.store8 offset=8192 (i32.const 0) (local.get $byte))
    (if (i32.lt_s (call $flush (i32.const 1) (i32.const 1)) (i32.const 0))
      (then (unreachable)))))
