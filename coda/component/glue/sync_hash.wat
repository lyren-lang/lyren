;; Ask for the hash of a file. Its two words of eight bytes align
;; either payload at offset 8, where the program expects the error.
(module
  (import "x" "m" (memory 1))
  (import "x" "T" (func $call (param i32 i32 i32 i32 i32)))
  (func (export "f")
    (param $d i32) (param $flags i32) (param $p i32) (param $n i32) (param $at i32)
    (call $call (local.get $d) (local.get $flags) (local.get $p)
      (local.get $n) (local.get $at))
    (if (i32.load8_u (local.get $at))
      (then
        (local.set $d (i32.load8_u offset=8 (local.get $at)))
        (i32.store offset=8 (local.get $at)
          (select (i32.const 36)
            (i32.sub (local.get $d) (i32.gt_u (local.get $d) (i32.const 1)))
            (i32.eq (local.get $d) (i32.const 1))))))))
