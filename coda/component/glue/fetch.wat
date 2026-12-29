;; Bytes of an open file from a place on. The host gives a stream from there, and one read of
;; it is enough, since the program knows where it goes on. The answer is how many came. If
;; none did, the future says whether that was the end of the file.
;;
;;   0      the numbers of the stream and of the future that says how it ended
;;   1024   whether the stream failed, and why
(module
  (import "x" "m" (memory 1))
  (import "x" "o" (func $open (param i32 i64 i32)))
  (import "x" "r" (func $fill (param i32 i32 i32) (result i32)))
  (import "x" "q" (func $close (param i32)))
  (import "x" "g" (func $end (param i32 i32) (result i32)))
  (import "x" "d" (func $drop (param i32)))
  (import "y" "s" (func $settle (param i32 i32) (result i32)))
  (func (export "r")
    (param $stream i32) (param $from i64) (param $at i32) (param $count i32) (result i32)
    (local $future i32)
    (call $open (local.get $stream) (local.get $from) (i32.const 0))
    (local.set $stream (i32.load (i32.const 0)))
    (local.set $future (i32.load offset=4 (i32.const 0)))
    (local.set $count
      (i32.shr_u
        (call $settle (local.get $stream)
          (call $fill (local.get $stream) (local.get $at) (local.get $count)))
        (i32.const 4)))
    (call $close (local.get $stream))
    (if (i32.eqz (local.get $count))
      (then
        (drop (call $settle
          (local.get $future) (call $end (local.get $future) (i32.const 1024))))))
    (call $drop (local.get $future))
    (local.get $count)))
