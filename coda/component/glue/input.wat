;; `read` of the program: the next byte of the standard input, or -1 at the end and ever
;; after. A failure of the stream is a trap.
;;
;;   0   what a read gives: whether it failed, then the address and the length
;;   16  the address of the next byte
;;   20  how many bytes are left there
;;   24  the stream, which is 0 before the first read and -1 behind the end
(module
  (import "x" "m" (memory 1))
  (import "x" "i" (func $open (result i32)))
  (import "x" "r" (func $fill (param i32 i64 i32)))
  (func (export "r") (result i32)
    (local $at i32)
    (loop $again
      (if (i32.eqz (i32.load offset=20 (i32.const 0)))
        (then
          (if (i32.eqz (i32.load offset=24 (i32.const 0)))
            (then (i32.store offset=24 (i32.const 0) (call $open))))
          (if (i32.eq (i32.load offset=24 (i32.const 0)) (i32.const -1))
            (then (return (i32.const -1))))
          (call $fill
            (i32.load offset=24 (i32.const 0)) (i64.const 4096) (i32.const 0))
          (if (i32.load8_u (i32.const 0))
            (then
              (if (i32.eqz (i32.load8_u offset=4 (i32.const 0)))
                (then (unreachable)))
              (i32.store offset=24 (i32.const 0) (i32.const -1)))
            (else
              (i32.store offset=16 (i32.const 0)
                (i32.load offset=4 (i32.const 0)))
              (i32.store offset=20 (i32.const 0)
                (i32.load offset=8 (i32.const 0)))))
          (br $again))))
    (i32.store offset=20 (i32.const 0)
      (i32.sub (i32.load offset=20 (i32.const 0)) (i32.const 1)))
    (i32.store offset=16 (i32.const 0)
      (i32.add
        (local.tee $at (i32.load offset=16 (i32.const 0)))
        (i32.const 1)))
    (i32.load8_u (local.get $at))))
