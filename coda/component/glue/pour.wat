;; `fd_read` of WASI Preview 1 for the standard input of WASI 0.3, with a list of one range.
;; The answer is 1 for a failure, which comes behind the bytes that were there before it. At
;; the end and ever after no byte comes. The list can be in the bytes that the host uses, so
;; this reads it first.
;;
;;   0   the numbers of the stream and of the future that says how it ended
;;   8   whether the stream failed
(module
  (import "x" "m" (memory 1))
  (import "x" "i" (func $open (param i32)))
  (import "x" "r" (func $fill (param i32 i32 i32) (result i32)))
  (import "x" "g" (func $end (param i32 i32) (result i32)))
  (import "y" "s" (func $settle (param i32 i32) (result i32)))
  ;; 0 before the first read, and -1 behind the end.
  (global $stream (mut i32) (i32.const 0))
  ;; 0 when it has said how the stream ended.
  (global $future (mut i32) (i32.const 0))
  (func (export "r") (param $at i32) (param $list i32) (param $count i32) (param $came i32)
    (result i32)
    (local $got i32)
    (local.set $at (i32.load (local.get $list)))
    (local.set $count (i32.load offset=4 (local.get $list)))
    (if (i32.eqz (global.get $stream))
      (then
        (call $open (i32.const 0))
        (global.set $stream (i32.load (i32.const 0)))
        (global.set $future (i32.load offset=4 (i32.const 0)))))
    (if (i32.ne (global.get $stream) (i32.const -1))
      (then
        (local.set $got
          (call $settle (global.get $stream)
            (call $fill (global.get $stream) (local.get $at) (local.get $count))))
        (if (i32.and (local.get $got) (i32.const 15))
          (then (global.set $stream (i32.const -1))))))
    (i32.store (local.get $came)
      (local.tee $got (i32.shr_u (local.get $got) (i32.const 4))))
    (if (i32.or
          (i32.or (local.get $got) (i32.eqz (global.get $future)))
          (i32.ne (global.get $stream) (i32.const -1)))
      (then (return (i32.const 0))))
    (drop (call $settle
      (global.get $future) (call $end (global.get $future) (i32.const 8))))
    (global.set $future (i32.const 0))
    (i32.load8_u offset=8 (i32.const 0))))
