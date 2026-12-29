;; Bytes for an open file from a place on, or behind its end for a place below 0. Each call has
;; a stream of its own, and the host says in a future how that ended. The answer is how many
;; went, which is 0 for a failure.
;;
;;   1024   whether the stream failed, and why
(module
  (import "x" "m" (memory 1))
  (import "x" "n" (func $new (result i64)))
  (import "x" "v" (func $write (param i32 i32 i64) (result i32)))
  (import "x" "p" (func $append (param i32 i32) (result i32)))
  (import "x" "w" (func $put (param i32 i32 i32) (result i32)))
  (import "x" "c" (func $close (param i32)))
  (import "x" "g" (func $end (param i32 i32) (result i32)))
  (import "x" "d" (func $drop (param i32)))
  (import "y" "s" (func $settle (param i32 i32) (result i32)))
  (func (export "w")
    (param $file i32) (param $to i64) (param $at i32) (param $count i32) (result i32)
    (local $both i64) (local $stream i32)
    (local.set $both (call $new))
    (local.set $stream (i32.wrap_i64 (i64.shr_u (local.get $both) (i64.const 32))))
    (local.set $file
      (if (result i32) (i64.lt_s (local.get $to) (i64.const 0))
        (then (call $append (local.get $file) (i32.wrap_i64 (local.get $both))))
        (else
          (call $write
            (local.get $file) (i32.wrap_i64 (local.get $both)) (local.get $to)))))
    (local.set $count
      (i32.shr_u
        (call $settle (local.get $stream)
          (call $put (local.get $stream) (local.get $at) (local.get $count)))
        (i32.const 4)))
    (call $close (local.get $stream))
    (drop (call $settle
      (local.get $file) (call $end (local.get $file) (i32.const 1024))))
    (call $drop (local.get $file))
    (select (i32.const 0) (local.get $count) (i32.load8_u (i32.const 1024)))))
