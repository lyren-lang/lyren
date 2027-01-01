;; The one place where a command of WASI 0.3 waits for all that its tasks ask for: connections
;; in talk.wat, names in lookup.wat and the standard input in hear.wat. They share the memory
;; of notes.wat with this module, where 64 bytes behind the first page belong to each handle.
;; Those of a stream or of a task of the host start with the place of its end:
;;
;;   16    the handle as long as that end waits for an event, or 0
;;   20    what the event said of a stream: how many bytes times 16, and 1 if it is closed
;;
;; The first page is for the host, which puts an event at 0. A set is a handle as well. Each call
;; of an export that lets others in has one of its own, see calls.wat, and all else shares one.
(module
  (import "x" "m" (memory 2))
  (import "x" "v" (func $new_set (result i32)))
  (import "x" "w" (func $join (param i32 i32)))
  (import "x" "x" (func $events (param i32 i32) (result i32)))
  (import "x" "y" (func $look (param i32 i32) (result i32)))
  (import "x" "z" (func $yield (result i32)))
  (import "x" "A" (func $until (param i64) (result i32)))
  (import "x" "B" (func $cancel (param i32) (result i32)))
  (import "x" "C" (func $drop_task (param i32)))
  ;; The set of who runs now, for all that `next` waits for.
  (global $set (export "g") (mut i32) (i32.const 0))

  ;; The bytes of a handle. The memory grows as far as they need.
  (func $slot (export "S") (param $handle i32) (result i32)
    (local $more i32)
    (local.set $handle
      (i32.add (i32.shl (local.get $handle) (i32.const 6)) (i32.const 65536)))
    (local.set $more
      (i32.sub (i32.shr_u (local.get $handle) (i32.const 16)) (memory.size)))
    (if (i32.ge_s (local.get $more) (i32.const 0))
      (then
        (if (i32.eq (memory.grow (i32.add (local.get $more) (i32.const 1))) (i32.const -1))
          (then (unreachable)))))
    (local.get $handle))

  ;; The next event of a handle belongs to this end. A handle is in the set only as long as
  ;; `next` can wait for it, since the host stops nothing that is there.
  (func $watch (export "E") (param $handle i32) (param $at i32)
    (i32.store offset=16 (local.get $at) (local.get $handle))
    (i32.store (call $slot (local.get $handle)) (local.get $at))
    (call $join (local.get $handle) (call $events_of)))

  (func $events_of (export "G") (result i32)
    (if (i32.eqz (global.get $set)) (then (global.set $set (call $new_set))))
    (global.get $set))

  ;; End a task of the host that is not over.
  (func $give_up (param $task i32)
    (call $join (local.get $task) (i32.const 0))
    (drop (call $cancel (local.get $task)))
    (call $drop_task (local.get $task)))

  ;; Wait until something has an event or the clock shows a time, and give the handle of the
  ;; event, or 0. With the time 0 this looks only for what is there already, and with one that
  ;; is over the host can go on before. A time from 2^61 on never comes.
  (func (export "9") (param $when i64) (result i32)
    (local $timer i32) (local $event i32)
    (block $came
      (if (i64.eqz (local.get $when))
        (then
          (local.set $event (call $look (call $events_of) (i32.const 0)))
          (br $came)))
      (if (i64.eqz (i64.shr_u (local.get $when) (i64.const 61)))
        (then
          (local.set $timer
            (i32.shr_u (call $until (local.get $when)) (i32.const 4)))
          (if (i32.eqz (local.get $timer))
            (then
              (drop (call $yield))
              (local.set $event (call $look (call $events_of) (i32.const 0)))
              (br $came)))
          (call $join (local.get $timer) (call $events_of))))
      (local.set $event (call $events (call $events_of) (i32.const 0)))
      (if (local.get $timer)
        (then
          (if (i32.eq (i32.load (i32.const 0)) (local.get $timer))
            (then
              (call $drop_task (local.get $timer))
              (return (i32.const 0))))
          (call $give_up (local.get $timer)))))
    (call $came (local.get $event) (i32.load (i32.const 0)) (i32.load offset=4 (i32.const 0))))

  ;; Note an event for the end that it belongs to, and give its handle, or 0 if nobody waits
  ;; for that.
  (func $came (export "F") (param $event i32) (param $handle i32) (param $word i32)
    (result i32)
    (local $at i32)
    (if (i32.eqz (local.get $event)) (then (return (i32.const 0))))
    (local.set $at (i32.load (call $slot (local.get $handle))))
    (if (i32.eq (local.get $event) (i32.const 1))
      (then
        ;; A task that another component had to put off has only begun. It stays in the set.
        (if (i32.eq (local.get $word) (i32.const 1)) (then (return (i32.const 0))))))
    (i32.store offset=16 (local.get $at) (i32.const 0))
    ;; Only calls.wat keeps a completed task, at byte 32 of its own slot.
    ;; A pending connect in talk.wat uses byte 20 of the socket slot. Storing the
    ;; event word there at offset 20 would overwrite the host's result at byte 40.
    (if (i32.and
          (i32.eq (local.get $event) (i32.const 1))
          (i32.ne (local.get $at)
            (i32.add (call $slot (local.get $handle)) (i32.const 32))))
      (then (call $drop_task (local.get $handle)))
      (else
        (call $join (local.get $handle) (i32.const 0))
        (i32.store offset=20 (local.get $at) (local.get $word))))
    (local.get $handle))

  ;; A task of the host without an end of its own uses its own bytes, which stay until its
  ;; event or its end here.
  (func (export "D") (param $task i32) (param $cancelled i32)
    (if (local.get $cancelled) (then (call $give_up (local.get $task)) (return)))
    (call $watch (local.get $task) (call $slot (local.get $task)))))
