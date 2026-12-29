;; The memory for the arguments of a program. The host asks for room with `a`, first for the
;; row of all arguments and then for the bytes of each. It may ask for more or less of the
;; last piece, so nothing stands behind that. What does not fit in 64 MiB is a trap.
;;
;;   0   the address of the row, which is 0 before the first question for an argument
;;   4   how many arguments there are
;;   8   the row, with an address and a length for each, and then their bytes
(module
  (memory (export "m") 1 1024)
  (global $next (mut i32) (i32.const 8))
  (func (export "a")
    (param $old i32) (param i32) (param $align i32) (param $size i32) (result i32)
    (if (i32.eqz (local.get $old))
      (then
        (local.set $old
          (i32.and
            (i32.add
              (global.get $next) (i32.sub (local.get $align) (i32.const 1)))
            (i32.sub (i32.const 0) (local.get $align))))))
    (if (i32.gt_u (local.get $size) (i32.const 67108864)) (then (unreachable)))
    (global.set $next (i32.add (local.get $old) (local.get $size)))
    (loop $again
      (if (i32.gt_u (global.get $next) (i32.shl (memory.size) (i32.const 16)))
        (then
          (br_if $again
            (i32.ne (memory.grow (i32.const 1)) (i32.const -1)))
          (unreachable))))
    (local.get $old)))
