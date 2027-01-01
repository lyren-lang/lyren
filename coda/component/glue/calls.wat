;; Calls of functions of the world that can take their time, for a program whose tasks wait for
;; them beside other things. Each is a task of the host. Its number stands for the call as
;; long as the program has not asked for its end, so no other one gets that number:
;;
;;   ] TASK 0   the program waits for it from now on
;;   ] TASK 1   1 if it is not over, and else 0. Then its number is free
;;   ] TASK 2   gives it up. 1 says that its result came all the same
;;
;; It is an end of events.wat in the upper half of the bytes of its own handle.
(module
  (import "x" "m" (memory 2))
  (import "x" "w" (func $join (param i32 i32)))
  (import "x" "B" (func $cancel (param i32) (result i32)))
  (import "x" "C" (func $drop_task (param i32)))
  (import "x" "S" (func $slot (param i32) (result i32)))
  (import "x" "E" (func $watch (param i32 i32)))

  (func (export "]") (param $task i32) (param $asks i32) (result i32)
    (local $at i32) (local $came i32)
    (local.set $at (i32.add (call $slot (local.get $task)) (i32.const 32)))
    (if (i32.eqz (local.get $asks))
      (then
        (call $watch (local.get $task) (local.get $at))
        (return (i32.const 1))))
    (local.set $came (i32.eq (local.get $asks) (i32.const 2)))
    (if (i32.load offset=16 (local.get $at))
      (then
        (if (i32.eqz (local.get $came)) (then (return (i32.const 1))))
        (call $join (local.get $task) (i32.const 0))
        ;; 2 is the state of a task that has returned.
        (local.set $came (i32.eq (call $cancel (local.get $task)) (i32.const 2)))))
    (call $drop_task (local.get $task))
    (local.get $came)))
