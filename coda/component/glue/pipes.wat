;; Streams and futures of the world, for a program that has channels. The host plays the other
;; end of a channel: it sends what it reads from a stream, and what it receives goes into one.
;; A future is a stream of one item. The block of a channel has the form of channels.lyr, and
;; the host moves the items between that and the other component without a copy.
;;
;;   ^ HANDLE KIND BLOCK STRIDE UNITS   read from a stream into the channel
;;   _ KIND BLOCK STRIDE UNITS          a new stream of what the channel gets. This is the
;;                                      end for another component
;;   ` ASKS                             with 0 moves what it can now. 0 if that was nothing, 1
;;                                      if it was something, and else a block that nobody has
;;                                      any more, with its units in its second word. With 1
;;                                      says whether any stream is left
;;
;; A kind has four functions in the table: what moves items of a stream, or else of a future,
;; what stops a read or makes a stream, and what drops the end. The 64 bytes of a handle in the
;; memory of notes.wat have from 32 on the end of events.wat, and here
;;
;;   4   the next handle         16  the bytes of an item
;;   8   the block               20  the units of the block
;;   12  the place in the table  24  1 as long as the host moves something
;;                               28  0 for a read and 1 for a write
(module
  (import "x" "m" (memory 2))
  (import "x" "n" (memory $n 1))
  (import "x" "t" (table $t 1 funcref))
  (import "x" "w" (func $join (param i32 i32)))
  (import "x" "S" (func $slot (param i32) (result i32)))
  (import "x" "E" (func $watch (param i32 i32)))
  ;; The set of who runs now. Its bytes have the first of its streams.
  (import "x" "G" (func $set (result i32)))
  (type $items (func (param i32 i32 i32) (result i32)))
  (type $value (func (param i32 i32) (result i32)))
  (type $stop (func (param i32) (result i32)))
  (type $make (func (result i64)))
  (type $drop (func (param i32)))

  (func $keep (export "^") (param $end i32) (param $kind i32) (param $block i32)
    (param $stride i32) (param $units i32)
    (local $at i32) (local $set i32)
    (local.set $at (call $slot (local.get $end)))
    (i32.store offset=4 (local.get $at) (i32.load offset=12 (local.tee $set (call $here))))
    (i32.store offset=8 (local.get $at) (local.get $block))
    (i32.store offset=12 (local.get $at) (i32.shl (local.get $kind) (i32.const 2)))
    (i32.store offset=16 (local.get $at) (local.get $stride))
    (i32.store offset=20 (local.get $at) (local.get $units))
    (i64.store offset=24 (local.get $at) (i64.const 0))
    (i32.store offset=12 (local.get $set) (local.get $end)))

  (func $here (result i32) (call $slot (call $set)))

  (func (export "_") (param $kind i32) (param $block i32) (param $stride i32)
    (param $units i32) (result i32)
    (local $ends i64) (local $end i32)
    (local.set $ends
      (call_indirect $t (type $make)
        (i32.add (i32.shl (local.get $kind) (i32.const 2)) (i32.const 2))))
    (local.set $end (i32.wrap_i64 (i64.shr_u (local.get $ends) (i64.const 32))))
    (call $keep (local.get $end) (local.get $kind) (local.get $block) (local.get $stride)
      (local.get $units))
    (i32.store offset=28 (call $slot (local.get $end)) (i32.const 1))
    (i32.wrap_i64 (local.get $ends)))

  ;; What the host says of a transfer: how many items times 16, and 1 if the other side is
  ;; gone. Behind the one of a future nothing follows.
  (func $said (param $kind i32) (param $word i32) (result i32)
    (select (i32.const 17) (local.get $word)
      (i32.and (i32.eqz (local.get $word))
        (ref.is_null (table.get $t (local.get $kind))))))

  (func $move (param $kind i32) (param $end i32) (param $at i32) (param $count i32)
    (result i32)
    (if (result i32) (ref.is_null (table.get $t (local.get $kind)))
      (then
        (call $said (local.get $kind)
          (call_indirect $t (type $value) (local.get $end) (local.get $at)
            (i32.add (local.get $kind) (i32.const 1)))))
      (else
        (call_indirect $t (type $items) (local.get $end) (local.get $at) (local.get $count)
          (local.get $kind)))))

  (func (export "`") (param $asks i32) (result i32)
    (local $end i32) (local $before i32) (local $at i32) (local $moved i32)
    (local $block i32) (local $state i32) (local $kind i32) (local $writes i32)
    (local $word i32) (local $count i32) (local $room i32) (local $set i32)
    (local.set $end (i32.load offset=12 (local.tee $set (call $here))))
    (if (local.get $asks) (then (return (i32.ne (local.get $end) (i32.const 0)))))
    (loop $each
      (if (i32.eqz (local.get $end)) (then (return (local.get $moved))))
      (local.set $at (call $slot (local.get $end)))
      (local.set $block (i32.load offset=8 (local.get $at)))
      (local.set $kind (i32.load offset=12 (local.get $at)))
      (local.set $writes (i32.load offset=28 (local.get $at)))
      (local.set $state (i32.load $n (local.get $block)))
      (local.set $room (i32.load $n offset=8 (local.get $block)))
      (block $none
        (block $done
          (if (i32.load offset=24 (local.get $at))
            (then
              (if (i32.load offset=48 (local.get $at))
                (then
                  ;; The host still moves something. Only a read stops if nobody receives.
                  (br_if $none
                    (i32.or (local.get $writes)
                      (i32.eqz (i32.and (local.get $state) (i32.const 2)))))
                  (i32.store offset=48 (local.get $at) (i32.const 0))
                  (call $join (local.get $end) (i32.const 0))
                  (local.set $word
                    (call_indirect $t (type $stop) (local.get $end)
                      (i32.add (local.get $kind) (i32.const 2)))))
                (else (local.set $word (i32.load offset=52 (local.get $at)))))
              (i32.store offset=24 (local.get $at) (i32.const 0))
              (local.set $word (call $said (local.get $kind) (local.get $word)))
              (br $done)))
          (if (local.get $writes)
            (then
              (local.set $count (i32.shr_u (local.get $state) (i32.const 5)))
              (if (i32.eqz (local.get $count))
                (then
                  (local.set $word (i32.const 1))
                  (br_if $done (i32.and (local.get $state) (i32.const 1)))
                  ;; Without room of its own the channel takes an item for a receive.
                  (br_if $none
                    (i32.ne (i32.and (local.get $state) (i32.const 12)) (i32.const 4)))
                  (i32.store $n (local.get $block)
                    (i32.or (local.get $state) (i32.const 8)))
                  (local.set $moved (i32.const 1))
                  (br $none)))
              (local.set $word (i32.load $n offset=4 (local.get $block)))
              (local.set $room (i32.sub (local.get $room) (local.get $word)))
              (local.set $word
                (call $move (local.get $kind) (local.get $end)
                  (i32.add
                    (i32.add (local.get $block) (i32.const 24))
                    (i32.mul (local.get $word) (i32.load offset=16 (local.get $at))))
                  (select (local.get $count) (local.get $room)
                    (i32.lt_u (local.get $count) (local.get $room))))))
            (else
              (local.set $word (i32.const 1))
              (br_if $done (i32.and (local.get $state) (i32.const 2)))
              (br_if $none (i32.gt_u (local.get $state) (i32.const 31)))
              (i32.store $n offset=4 (local.get $block) (i32.const 0))
              (i32.store $n offset=12 (local.get $block) (i32.const 0))
              (local.set $word
                (call $move (local.get $kind) (local.get $end)
                  (i32.add (local.get $block) (i32.const 24)) (local.get $room)))))
          (br_if $done (i32.ne (local.get $word) (i32.const -1)))
          (i32.store offset=24 (local.get $at) (i32.const 1))
          (call $watch (local.get $end) (i32.add (local.get $at) (i32.const 32)))
          (br $none))
        (local.set $moved (i32.const 1))
        (local.set $count (i32.shr_u (local.get $word) (i32.const 4)))
        (local.set $room (i32.load $n offset=8 (local.get $block)))
        (if (local.get $writes)
          (then
            (local.set $state
              (i32.sub (local.get $state) (i32.shl (local.get $count) (i32.const 5))))
            (if (local.get $count)
              (then (local.set $state (i32.and (local.get $state) (i32.const -9)))))
            (local.set $count
              (i32.add (local.get $count) (i32.load $n offset=4 (local.get $block))))
            (i32.store $n offset=4 (local.get $block)
              (select (i32.const 0) (local.get $count)
                (i32.eq (local.get $count) (local.get $room)))))
          (else
            (local.set $state
              (i32.add (local.get $state) (i32.shl (local.get $count) (i32.const 5))))
            (i32.store $n offset=12 (local.get $block)
              (select (i32.const 0) (local.get $count)
                (i32.eq (local.get $count) (local.get $room))))))
        (if
          (i32.or (i32.and (local.get $word) (i32.const 15))
            (i32.and (i32.eqz (local.get $writes)) (i32.and (local.get $state) (i32.const 2))))
          (then
            (call_indirect $t (type $drop) (local.get $end)
              (i32.add (local.get $kind) (i32.const 3)))
            (local.set $state
              (i32.or (local.get $state)
                (select (i32.const 18) (i32.const 1) (local.get $writes))))
            (i32.store $n (local.get $block) (local.get $state))
            (local.set $end (i32.load offset=4 (local.get $at)))
            (if (local.get $before)
              (then (i32.store offset=4 (call $slot (local.get $before)) (local.get $end)))
              (else (i32.store offset=12 (local.get $set) (local.get $end))))
            ;; Who leaves last gives the block back.
            (if
              (i32.and (local.get $state)
                (select (i32.const 1) (i32.const 16) (local.get $writes)))
              (then
                (i32.store $n offset=4 (local.get $block) (i32.load offset=20 (local.get $at)))
                (return (local.get $block))))
            (br $each)))
        (i32.store $n (local.get $block) (local.get $state)))
      (local.set $before (local.get $end))
      (local.set $end (i32.load offset=4 (local.get $at)))
      (br $each))
    (unreachable)))
