;; The memory of a command with files, here one page of it. A name that the host gives needs
;; room of its own. A program reads one before it asks for the next, so they go around in the
;; part of the first page that begins here:
;;
;;   2048   the names
(module
  (memory (export "m") 1 1)
  (global $next (mut i32) (i32.const 2048))
  ;; For the folders that the host has opened, which all have to stay.
  (func $keep (export "l")
    (param $at i32) (param i32) (param i32) (param $count i32) (result i32)
    (local.set $at
      (i32.and (i32.add (global.get $next) (i32.const 3)) (i32.const -4)))
    (global.set $next (i32.add (local.get $at) (local.get $count)))
    (if (i32.gt_u (global.get $next) (i32.const 65536)) (then (unreachable)))
    (local.get $at))
  (func (export "a") (param i32) (param i32) (param i32) (param $count i32) (result i32)
    (if (i32.gt_u (local.get $count) (i32.sub (i32.const 65532) (global.get $next)))
      (then (global.set $next (i32.const 2048))))
    (call $keep (local.get 0) (local.get 1) (local.get 2) (local.get $count))))
