;; What an operation on a stream or a future of WASI 0.3 gives in the end. The host answers it
;; at once, or with -1 and an event later. Then this waits for the event.
;;
;;   0   the number of the stream or the future whose event it is
;;   4   what the operation gives
(module
  (import "x" "m" (memory 1))
  (import "x" "a" (func $new (result i32)))
  (import "x" "j" (func $join (param i32 i32)))
  (import "x" "b" (func $wait (param i32 i32) (result i32)))
  (global $set (mut i32) (i32.const 0))
  (func (export "s") (param $end i32) (param $given i32) (result i32)
    (if (i32.eq (local.get $given) (i32.const -1))
      (then
        (if (i32.eqz (global.get $set)) (then (global.set $set (call $new))))
        (call $join (local.get $end) (global.get $set))
        (drop (call $wait (global.get $set) (i32.const 0)))
        (call $join (local.get $end) (i32.const 0))
        (local.set $given (i32.load offset=4 (i32.const 0)))))
    (local.get $given)))
