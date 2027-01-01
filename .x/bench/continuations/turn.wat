;; The programs turn, quiet and once on second stacks (WasmFX).
(module
  (type $task (func (param i32 i32) (result i32)))
  (type $k (cont $task))
  (type $rest (func (result i32)))
  (type $r (cont $rest))
  (tag $yield)
  (func $dive (param $d i32) (param $n i32) (result i32)
    (if (result i32) (i32.eqz (local.get $d))
      (then (suspend $yield) (local.get $n))
      (else (i32.xor (call $dive (i32.sub (local.get $d) (i32.const 1)) (local.get $n)) (local.get $d)))))
  (func $rounds (param $left i32) (param $depth i32) (result i32) (local $sum i32)
    (loop $go
      (if (local.get $left) (then
        (local.set $sum (i32.xor (local.get $sum) (call $dive (local.get $depth) (local.get $left))))
        (local.set $left (i32.sub (local.get $left) (i32.const 1)))
        (br $go))))
    (local.get $sum))
  (elem declare func $rounds)
  ;; quiet: the same calls, and a turn only for n = 0, which never comes.
  (func $hush (param $d i32) (param $n i32) (result i32)
    (if (result i32) (i32.eqz (local.get $d))
      (then (if (i32.eqz (local.get $n)) (then (suspend $yield))) (local.get $n))
      (else (i32.xor (call $hush (i32.sub (local.get $d) (i32.const 1)) (local.get $n)) (local.get $d)))))
  (func (export "quiet") (param $left i32) (param $depth i32) (result i32) (local $sum i32)
    (loop $go
      (if (local.get $left) (then
        (local.set $sum (i32.xor (local.get $sum) (call $hush (local.get $depth) (local.get $left))))
        (local.set $left (i32.sub (local.get $left) (i32.const 1)))
        (br $go))))
    (local.get $sum))

  (func $start (param $n i32) (param $d i32) (result (ref null $r))
    (block $y (result (ref $r))
      (drop (resume $k (on $yield $y) (local.get $n) (local.get $d) (cont.new $k (ref.func $rounds))))
      (return (ref.null $r))))
  (func (export "main") (param $n i32) (param $d i32) (result i32)
    (local $a (ref null $r)) (local $b (ref null $r)) (local $t (ref null $r)) (local $sum i32)
    (local.set $a (call $start (local.get $n) (local.get $d)))
    (local.set $b (call $start (local.get $n) (local.get $d)))
    (loop $turn
      (if (i32.eqz (ref.is_null (local.get $a))) (then
        (local.set $t (block $y (result (ref $r))
          (local.set $sum (i32.xor (local.get $sum)
            (resume $r (on $yield $y) (ref.as_non_null (local.get $a)))))
          (local.set $a (local.get $b)) (local.set $b (ref.null $r)) (br $turn)))
        (local.set $a (local.get $b)) (local.set $b (local.get $t))
        (br_if $turn (i32.eqz (ref.is_null (local.get $a))))
        (local.set $a (local.get $b)) (local.set $b (ref.null $r)) (br $turn))))
    (local.get $sum))
  (func (export "once") (param $n i32) (param $d i32) (result i32) (local $c (ref null $r)) (local $sum i32)
    (loop $go
      (if (local.get $n) (then
        (local.set $c (call $start (i32.const 1) (local.get $d)))
        (block $y (result (ref $r))
          (local.set $sum (i32.xor (local.get $sum) (resume $r (on $yield $y) (ref.as_non_null (local.get $c)))))
          (local.set $n (i32.sub (local.get $n) (i32.const 1))) (br $go))
        (unreachable))))
    (local.get $sum))
)
