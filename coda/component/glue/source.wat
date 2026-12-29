;; `read` of the program for WASI 0.3: the next byte of the standard input, or -1 at the end
;; and ever after. A failure of the stream is a trap. pour.wat brings the bytes here, and what
;; it takes and gives are the same two words.
;;
;;   16    the address of the next byte
;;   20    how many bytes are left there
;;   4096  the bytes
(module
  (import "x" "m" (memory 1))
  (import "y" "r" (func $pour (param i32 i32 i32 i32) (result i32)))
  (func (export "r") (result i32)
    (local $at i32)
    (if (i32.eqz (i32.load offset=20 (i32.const 0)))
      (then
        (i64.store offset=16 (i32.const 0) (i64.const 0x100000001000))
        (if (call $pour (i32.const 0) (i32.const 16) (i32.const 1) (i32.const 20))
          (then (unreachable)))
        (if (i32.eqz (i32.load offset=20 (i32.const 0)))
          (then (return (i32.const -1))))))
    (i32.store offset=20 (i32.const 0)
      (i32.sub (i32.load offset=20 (i32.const 0)) (i32.const 1)))
    (i32.store offset=16 (i32.const 0)
      (i32.add
        (local.tee $at (i32.load offset=16 (i32.const 0)))
        (i32.const 1)))
    (i32.load8_u (local.get $at))))
