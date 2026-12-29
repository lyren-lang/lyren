;; The memory of talk, which grows there. The host puts one text at a time into it, the name of
;; a failure that WASI has no word for:
;;
;;   64   the text
(module
  (memory (export "m") 2)
  (func (export "a") (param i32) (param i32) (param i32) (param $count i32) (result i32)
    (if (i32.gt_u (local.get $count) (i32.const 65472)) (then (unreachable)))
    (i32.const 64)))
