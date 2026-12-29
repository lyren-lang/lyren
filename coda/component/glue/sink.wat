;; `send` of the program for WASI 0.3. Each call has a stream of its own, and the host says in
;; a future how that ended. So the bytes have left the program when the call comes back. The
;; answer is the count, or the number of Linux for the reason of a failure below 0: EBADF for a
;; stream that nobody has, EPIPE for one that the host has closed and EIO for any other.
;;
;;   8   whether the stream failed
;;   9   why it did, which is 2 for a closed one
(module
  (import "x" "m" (memory 1))
  (import "x" "n" (func $new (result i64)))
  (import "x" "o" (func $output (param i32) (result i32)))
  (import "x" "e" (func $errors (param i32) (result i32)))
  (import "x" "w" (func $put (param i32 i32 i32) (result i32)))
  (import "x" "c" (func $close (param i32)))
  (import "x" "g" (func $end (param i32 i32) (result i32)))
  (import "x" "d" (func $drop (param i32)))
  (import "y" "s" (func $settle (param i32 i32) (result i32)))
  (func (export "f") (param $stream i32) (param $at i32) (param $count i32) (result i32)
    (local $both i64)
    (if (i32.gt_u (i32.sub (local.get $stream) (i32.const 1)) (i32.const 1))
      (then (return (i32.const -9))))
    (if (i32.eqz (local.get $count)) (then (return (i32.const 0))))
    (local.set $both (call $new))
    (local.set $stream
      (if (result i32) (i32.eq (local.get $stream) (i32.const 1))
        (then (call $output (i32.wrap_i64 (local.get $both))))
        (else (call $errors (i32.wrap_i64 (local.get $both))))))
    (local.set $count
      (call $settle
        (i32.wrap_i64 (i64.shr_u (local.get $both) (i64.const 32)))
        (call $put
          (i32.wrap_i64 (i64.shr_u (local.get $both) (i64.const 32)))
          (local.get $at) (local.get $count))))
    (call $close (i32.wrap_i64 (i64.shr_u (local.get $both) (i64.const 32))))
    (drop (call $settle
      (local.get $stream) (call $end (local.get $stream) (i32.const 8))))
    (call $drop (local.get $stream))
    (if (i32.load8_u offset=8 (i32.const 0))
      (then
        (return
          (select (i32.const -32) (i32.const -5)
            (i32.eq (i32.load8_u offset=9 (i32.const 0)) (i32.const 2))))))
    (select
      (local.tee $count (i32.shr_u (local.get $count) (i32.const 4)))
      (i32.const -32)
      (local.get $count))))
