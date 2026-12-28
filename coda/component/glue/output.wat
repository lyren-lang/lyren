;; `write` of the program: one byte to the standard output. It has left the program when
;; the call comes back, so a trap behind it loses nothing. A failure is a trap.
;;
;;   0   whether the write failed
;;   28  the stream, which is 0 before the first write
;;   32  the byte
(module
  (import "x" "m" (memory 1))
  (import "x" "o" (func $open (result i32)))
  (import "x" "w" (func $flush (param i32 i32 i32 i32)))
  (func (export "w") (param $byte i32)
    (if (i32.eqz (i32.load offset=28 (i32.const 0)))
      (then (i32.store offset=28 (i32.const 0) (call $open))))
    (i32.store8 offset=32 (i32.const 0) (local.get $byte))
    (call $flush
      (i32.load offset=28 (i32.const 0)) (i32.const 32) (i32.const 1) (i32.const 0))
    (if (i32.load8_u (i32.const 0)) (then (unreachable)))))
