;; Files of WASI 0.3 for a program whose tasks wait for them beside other things. Each read
;; of a file has one stream from its start, whose number stands for it:
;;
;;   ?  opens it. This asks the host for the stream and for nothing of the file
;;   @  gives what has come and never waits: how many bytes, 0 at the end, -11 if there are
;;      none yet, or 0 - 256 - the number of an error-code
;;   [  gives the handle whose event says that it is worth to ask again, or 0 if it is so
;;      already
;;   \  ends it, also while the host still reads
;;
;; The host reads ahead into a page of lookup_room.wat that belongs to the stream, never into
;; the memory of the program. That may give its bytes back at any time. Behind the last byte
;; the future of the stream says whether that was the end of the file, which can take as long
;; as a read. Only then `@` gives the end or the error.
;;
;; The stream is an end of events.wat in the 64 bytes of its own handle, and waits there for
;; itself or for its future:
;;
;;   24   the future
;;   28   0 if nothing is asked, 1 for the stream, 2 for the future and 3 behind its answer
;;   32   the page, where the bytes that are left start and how many they are
;;   44   that answer, whose error-code is at 48
(module
  (import "x" "m" (memory 2))
  (import "y" "m" (memory 1))
  (import "x" "n" (memory 1))
  (import "x" "o" (func $open (param i32 i64 i32)))
  (import "x" "r" (func $read (param i32 i32 i32) (result i32)))
  (import "x" "k" (func $unread (param i32) (result i32)))
  (import "x" "l" (func $drop_read (param i32)))
  (import "x" "t" (func $end (param i32 i32) (result i32)))
  (import "x" "c" (func $unend (param i32) (result i32)))
  (import "x" "u" (func $drop_end (param i32)))
  (import "x" "w" (func $join (param i32 i32)))
  (import "x" "S" (func $slot (param i32) (result i32)))
  (import "x" "E" (func $watch (param i32 i32)))
  (import "y" "a" (func $alloc (param i32 i32 i32 i32) (result i32)))
  (import "y" "f" (func $free (param i32)))

  (func (export "?") (param $file i32) (result i32)
    (local $at i32)
    (call $open (local.get $file) (i64.const 0) (i32.const 0))
    (local.set $at (call $slot (local.tee $file (i32.load (i32.const 0)))))
    (memory.fill (local.get $at) (i32.const 0) (i32.const 64))
    (i32.store offset=24 (local.get $at) (i32.load offset=4 (i32.const 0)))
    (i32.store offset=32 (local.get $at)
      (call $alloc (i32.const 0) (i32.const 0) (i32.const 8) (i32.const 65536)))
    (local.get $file))

  ;; Whether there is something for the program: bytes, the end or an error. If not, the
  ;; stream waits for an event then.
  (func $there (param $stream i32) (param $at i32) (result i32)
    (local $given i32) (local $page i32)
    (loop $again
      (if (i32.load offset=40 (local.get $at)) (then (return (i32.const 1))))
      (if (i32.eq (i32.load offset=28 (local.get $at)) (i32.const 3))
        (then (return (i32.const 1))))
      (if (i32.load offset=16 (local.get $at)) (then (return (i32.const 0))))
      (if (i32.eq (i32.load offset=28 (local.get $at)) (i32.const 2))
        (then
          (i32.store offset=28 (local.get $at) (i32.const 3))
          (return (i32.const 1))))
      (local.set $page (i32.load offset=32 (local.get $at)))
      (if (i32.load offset=28 (local.get $at))
        (then (local.set $given (i32.load offset=20 (local.get $at))))
        (else
          (local.set $given
            (call $read (local.get $stream) (local.get $page) (i32.const 65536)))
          (if (i32.eq (local.get $given) (i32.const -1))
            (then
              (i32.store offset=28 (local.get $at) (i32.const 1))
              (call $watch (local.get $stream) (local.get $at))
              (return (i32.const 0))))))
      (i32.store offset=28 (local.get $at) (i32.const 0))
      (i32.store offset=36 (local.get $at) (local.get $page))
      (i32.store offset=40 (local.get $at)
        (i32.shr_u (local.get $given) (i32.const 4)))
      (if (i32.eq (i32.and (local.get $given) (i32.const 15)) (i32.const 1))
        (then
          (local.set $given (i32.load offset=24 (local.get $at)))
          (i32.store offset=28 (local.get $at) (i32.const 3))
          (if (i32.eq
                (call $end (local.get $given) (i32.add (local.get $at) (i32.const 44)))
                (i32.const -1))
            (then
              (i32.store offset=28 (local.get $at) (i32.const 2))
              (call $watch (local.get $given) (local.get $at))))))
      (br $again))
    (unreachable))

  (func (export "@") (param $stream i32) (param $to i32) (param $count i32) (result i32)
    (local $at i32) (local $left i32) (local $from i32)
    (local.set $at (call $slot (local.get $stream)))
    (if (i32.eqz (call $there (local.get $stream) (local.get $at)))
      (then (return (i32.const -11))))
    (if (i32.eqz (local.tee $left (i32.load offset=40 (local.get $at))))
      (then
        (if (i32.eqz (i32.load8_u offset=44 (local.get $at)))
          (then (return (i32.const 0))))
        (return (i32.sub (i32.const -256) (i32.load8_u offset=48 (local.get $at))))))
    (if (i32.gt_u (local.get $count) (local.get $left))
      (then (local.set $count (local.get $left))))
    (local.set $from (i32.load offset=36 (local.get $at)))
    (memory.copy 2 1 (local.get $to) (local.get $from) (local.get $count))
    (i32.store offset=36 (local.get $at) (i32.add (local.get $from) (local.get $count)))
    (i32.store offset=40 (local.get $at) (i32.sub (local.get $left) (local.get $count)))
    (local.get $count))

  (func (export "[") (param $stream i32) (result i32)
    (local $at i32)
    (local.set $at (call $slot (local.get $stream)))
    (if (call $there (local.get $stream) (local.get $at)) (then (return (i32.const 0))))
    (i32.load offset=16 (local.get $at)))

  ;; The host writes nothing more once its read is cancelled, so the page can go.
  (func (export "\\") (param $stream i32)
    (local $at i32) (local $waits i32)
    (local.set $at (call $slot (local.get $stream)))
    (if (local.tee $waits (i32.load offset=16 (local.get $at)))
      (then
        (call $join (local.get $waits) (i32.const 0))
        (drop
          (if (result i32) (i32.eq (local.get $waits) (local.get $stream))
            (then (call $unread (local.get $waits)))
            (else (call $unend (local.get $waits)))))))
    (call $drop_read (local.get $stream))
    (call $drop_end (i32.load offset=24 (local.get $at)))
    (call $free (i32.load offset=32 (local.get $at)))))
