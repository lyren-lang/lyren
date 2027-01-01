;; The same functions as flow.wat for WASI 0.2, whose streams say with an event when a read
;; does not have to wait. The number of a read is a block of lookup_room, which starts with an
;; event for sync_poll.wat and its 0 at 12:
;;
;;   16   the stream
;;   20   0, or 256 and the number of the error-code if there is none
;;
;; A read puts its bytes at once where the program wants them, so nothing is under way when
;; one ends. The numbers of errors are those of 0.3, which has no would-block.
(module
  (import "x" "m" (memory 1))
  (import "x" "a" (func $alloc (param i32 i32 i32 i32) (result i32)))
  (import "x" "f" (func $free (param i32)))
  (import "x" "w" (func $watch (param i32 i32) (result i32)))
  (import "x" "c" (func $cancel (param i32)))
  (import "x" "o" (func $open (param i32 i64 i32)))
  (import "x" "t" (func $type (param i32 i32)))
  (import "x" "s" (func $subscribe (param i32) (result i32)))
  (import "x" "r" (func $read (param i32 i32 i32) (result i32)))
  (import "x" "l" (func $drop (param i32)))

  (func (export "?") (param $file i32) (result i32)
    (local $at i32) (local $n i32)
    (local.set $at
      (call $alloc (i32.const 0) (i32.const 0) (i32.const 4) (i32.const 32)))
    (memory.fill (local.get $at) (i32.const 0) (i32.const 32))
    (call $open (local.get $file) (i64.const 0) (i32.const 32))
    (if (i32.eqz (i32.load8_u (i32.const 32))) (then
      (i32.store offset=16 (local.get $at) (i32.load (i32.const 36)))
      (return (local.get $at))))
    (local.set $n (i32.load8_u (i32.const 36)))
    ;; Some hosts give bad-descriptor for a directory, see sync_fetch.wat.
    (call $type (local.get $file) (i32.const 40))
    (if (i32.eqz (i32.load8_u (i32.const 40))) (then
      (if (i32.eq (i32.load8_u (i32.const 41)) (i32.const 3)) (then
        (local.set $n (i32.const 14))))))
    (i32.store offset=20 (local.get $at) (i32.add (i32.const 256)
      (select (i32.const 36)
        (i32.sub (local.get $n) (i32.gt_u (local.get $n) (i32.const 1)))
        (i32.eq (local.get $n) (i32.const 1)))))
    (local.get $at))

  (func (export "@") (param $at i32) (param $to i32) (param $count i32) (result i32)
    (local $n i32)
    (if (local.tee $n (i32.load offset=20 (local.get $at))) (then
      (return (i32.sub (i32.const 0) (local.get $n)))))
    (local.set $n (call $read (i32.load offset=16 (local.get $at))
      (local.get $to) (local.get $count)))
    ;; A stream that fails later does not say why, which is io.
    (select (i32.const -268) (local.get $n) (i32.eq (local.get $n) (i32.const -5))))

  (func (export "[") (param $at i32) (result i32)
    (local $link i32)
    (if (i32.load offset=20 (local.get $at)) (then (return (i32.const 0))))
    (local.set $link (i32.load offset=4 (local.get $at)))
    (if (i32.eq (local.get $link) (i32.const 1)) (then
      (i32.store offset=4 (local.get $at) (i32.const 0))
      (return (i32.const 0))))
    (if (local.get $link) (then (return (local.get $at))))
    (call $watch (local.get $at)
      (call $subscribe (i32.load offset=16 (local.get $at)))))

  ;; The event goes before the stream that it belongs to.
  (func (export "\\") (param $at i32)
    (call $cancel (local.get $at))
    (if (i32.eqz (i32.load offset=20 (local.get $at))) (then
      (call $drop (i32.load offset=16 (local.get $at)))))
    (call $free (local.get $at))))
