;; The arguments of the program. `n` says how many there are, `s` how many bytes one has,
;; and `b` gives a byte of one. The program asks for no byte behind the end. An argument that
;; is not there is a trap. The host puts all of them on the shelf at the first call.
(module
  (import "x" "m" (memory 1))
  (import "x" "g" (func $get (param i32)))
  (func $count (export "n") (result i32)
    (if (i32.eqz (i32.load (i32.const 0))) (then (call $get (i32.const 0))))
    (i32.load offset=4 (i32.const 0)))
  (func $place (param $k i32) (result i32)
    (if (i32.ge_u (local.get $k) (call $count)) (then (unreachable)))
    (i32.add
      (i32.load (i32.const 0)) (i32.shl (local.get $k) (i32.const 3))))
  (func (export "s") (param $k i32) (result i32)
    (i32.load offset=4 (call $place (local.get $k))))
  (func (export "b") (param $k i32) (param $at i32) (result i32)
    (i32.load8_u
      (i32.add (i32.load (call $place (local.get $k))) (local.get $at)))))
