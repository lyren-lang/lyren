;; Calls in both directions that take their time. The program asks the world for some, and waits
;; for them beside other things. Each is a task of the host. Its number stands for the call as
;; long as the program has not asked for its end, so no other one gets that number:
;;
;;   ] TASK 0    the program waits for it from now on
;;   ] TASK 1    1 if it is not over, and else 0. Then its number is free
;;   ] TASK 2    gives it up. 1 says that its result came all the same
;;
;; It is an end of events.wat in the upper half of the bytes of its own handle.
;;
;; The world also calls the program. Such a call returns to the host as long as it waits, which
;; lets others in, and the host calls it back with an event. Each call has a set of its own. The
;; bytes of that have from 4 on the word that the program keeps for it, the timer, and the
;; first stream of pipes.wat:
;;
;;   ] WORD 3    a call begins. All that waits from now on belongs to it
;;   ] LOW 4     with the next one the time up to which it waits
;;   ] HIGH 5    what its function returns to the host: 1 if it can go on at once, or its set
;;   ] HANDLE 6  the host calls back with an event, whose words come in three turns
;;   ] WORD 7
;;   ] EVENT 8   gives the handle as tcp_next does, or -1 if the caller gives the call up
;;   ] 0 9       the word of the call that runs
;;   ] 0 10      the call is over. Gives how many others there are
;;   ] 0 11      the same for one that ends without a result since its caller gave it up
(module
  (import "x" "m" (memory 2))
  (import "x" "w" (func $join (param i32 i32)))
  (import "x" "A" (func $until (param i64) (result i32)))
  (import "x" "B" (func $cancel (param i32) (result i32)))
  (import "x" "C" (func $drop_task (param i32)))
  (import "x" "S" (func $slot (param i32) (result i32)))
  (import "x" "E" (func $watch (param i32 i32)))
  (import "x" "F" (func $came (param i32 i32 i32) (result i32)))
  (import "x" "G" (func $own_set (result i32)))
  (import "x" "H" (func $context (result i32)))
  (import "x" "I" (func $keep (param i32)))
  (import "x" "J" (func $drop_set (param i32)))
  (import "x" "K" (func $give_up))
  (import "x" "g" (global $set (mut i32)))
  (global $count (mut i32) (i32.const 0))
  (global $one (mut i32) (i32.const 0))
  (global $two (mut i32) (i32.const 0))

  (func (export "]") (param $word i32) (param $asks i32) (result i32)
    (local $at i32) (local $came i32)
    (block $ends
      (block $word_of
        (block $event
          (block $second
            (block $first
              (block $rests
                (block $begins
                  (block $task
                    (br_table $task $task $task $begins $first $rests $first $second $event
                      $word_of $ends (local.get $asks)))
                  (local.set $at (i32.add (call $slot (local.get $word)) (i32.const 32)))
                  (if (i32.eqz (local.get $asks))
                    (then
                      (call $watch (local.get $word) (local.get $at))
                      (return (i32.const 1))))
                  (local.set $came (i32.eq (local.get $asks) (i32.const 2)))
                  (if (i32.load offset=16 (local.get $at))
                    (then
                      (if (i32.eqz (local.get $came)) (then (return (i32.const 1))))
                      (call $join (local.get $word) (i32.const 0))
                      ;; 2 is the state of a task that has returned.
                      (local.set $came
                        (i32.eq (call $cancel (local.get $word)) (i32.const 2)))))
                  (call $drop_task (local.get $word))
                  (return (local.get $came)))
                ;; begins
                (global.set $count (i32.add (global.get $count) (i32.const 1)))
                (global.set $set (i32.const 0))
                (call $keep (call $own_set))
                (local.set $at (call $slot (global.get $set)))
                (i32.store offset=4 (local.get $at) (local.get $word))
                (i64.store offset=8 (local.get $at) (i64.const 0))
                (return (i32.const 0)))
              ;; rests
              (local.set $came (i32.const 1))
              (local.set $at (call $slot (global.get $set)))
              (if (i32.or (local.get $word) (i32.ne (global.get $one) (i32.const 1)))
                (then
                  (local.set $came
                    (i32.or (i32.shl (global.get $set) (i32.const 4)) (i32.const 2)))
                  ;; A time from 2^61 on never comes.
                  (if (i32.eqz (i32.shr_u (local.get $word) (i32.const 29)))
                    (then
                      (local.set $word
                        (i32.shr_u
                          (call $until
                            (i64.or
                              (i64.shl (i64.extend_i32_u (local.get $word)) (i64.const 32))
                              (i64.extend_i32_u (global.get $one))))
                          (i32.const 4)))
                      (i32.store offset=8 (local.get $at) (local.get $word))
                      (if (local.get $word)
                        (then (call $join (local.get $word) (global.get $set)))
                        (else (local.set $came (i32.const 1))))))))
              (global.set $set (i32.const 0))
              (return (local.get $came)))
            (global.set $one (local.get $word))
            (return (i32.const 0)))
          (global.set $two (local.get $word))
          (return (i32.const 0)))
        ;; event
        (global.set $set (call $context))
        (local.set $at (call $slot (global.get $set)))
        (local.set $came (i32.load offset=8 (local.get $at)))
        (if (local.get $came)
          (then
            (i32.store offset=8 (local.get $at) (i32.const 0))
            (if
              (i32.and
                (i32.eq (local.get $word) (i32.const 1))
                (i32.eq (global.get $one) (local.get $came)))
              (then (local.set $word (i32.const 0)))
              (else
                (call $join (local.get $came) (i32.const 0))
                (drop (call $cancel (local.get $came)))))
            (call $drop_task (local.get $came))))
        (if (i32.eq (local.get $word) (i32.const 6)) (then (return (i32.const -1))))
        (return (call $came (local.get $word) (global.get $one) (global.get $two))))
      (return (i32.load offset=4 (call $slot (global.get $set)))))
    (if (i32.eq (local.get $asks) (i32.const 11)) (then (call $give_up)))
    (call $drop_set (global.get $set))
    (global.set $set (i32.const 0))
    (global.set $count (i32.sub (global.get $count) (i32.const 1)))
    (global.get $count)))
