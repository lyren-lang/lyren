;; What is in a folder, one name after the other. `n` gives the next one and answers as the
;; host does: 16 if it came, and 1 more if the stream ended with that. `e` gives the stream and
;; its future back and says whether it failed.
;;
;;   1024   the kind of the file, the address of its name and the length of that, or whether
;;          the stream failed, and why
(module
  (import "x" "m" (memory 1))
  (import "x" "t" (func $take (param i32 i32 i32) (result i32)))
  (import "x" "l" (func $close (param i32)))
  (import "x" "g" (func $end (param i32 i32) (result i32)))
  (import "x" "d" (func $drop (param i32)))
  (import "y" "s" (func $settle (param i32 i32) (result i32)))
  (func (export "n") (param $stream i32) (result i32)
    (call $settle (local.get $stream)
      (call $take (local.get $stream) (i32.const 1024) (i32.const 1))))
  (func (export "e") (param $stream i32) (param $future i32) (result i32)
    (call $close (local.get $stream))
    (drop (call $settle
      (local.get $future) (call $end (local.get $future) (i32.const 1024))))
    (call $drop (local.get $future))
    (i32.load8_u (i32.const 1024))))
