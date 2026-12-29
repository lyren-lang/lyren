;; Connections over TCP of WASI 0.3 for a program that waits in one place for all of them. No
;; function but `next` waits for another program. What has nothing yet is -11, and a failure is
;; the number of Linux for its reason below 0. Then `wait` gives the handle whose event says
;; that it is worth to ask again, or 0 if that is so already, and `next` gives the handle of
;; such an event.
;;
;; This module has a memory of its own. A connection and a port have the handle of their
;; socket as their number, and 64 bytes for that behind the first page:
;;
;;   0     the end that hears: its stream, or -1 behind its end
;;   4     the future that says how that ended, or what it said
;;   8     the same two of the end that sends. A port has none, so the stream is 0
;;   16    the stream again as long as that end waits for an event, or 0
;;   24    the same of the end that sends
;;
;; and as long as the host makes a connection:
;;
;;   0     the socket and the address, which are what the host is asked for
;;   36    the task of the host, or 0
;;   40    how it went
;;
;; The 64 bytes of a stream or of a task start with the place of its end. An end is a place
;; whose event clears the word 16 bytes behind it. The first page is for the host:
;;
;;   0     an event, or what a function gives
;;   48    the numbers of Linux for the reasons of a failure
;;   64    its texts
(module
  (import "x" "m" (memory 2))
  (import "x" "a" (func $create (param i32 i32)))
  (import "x" "b" (func $bind
    (param i32 i32 i32 i32 i32 i32 i32 i32 i32 i32 i32 i32 i32 i32)))
  (import "x" "c" (func $listen (param i32 i32)))
  (import "x" "d" (func $connect (param i32 i32) (result i32)))
  (import "x" "e" (func $receive (param i32 i32)))
  (import "x" "f" (func $send (param i32 i32) (result i32)))
  (import "x" "g" (func $address (param i32 i32)))
  (import "x" "h" (func $drop_socket (param i32)))
  (import "x" "i" (func $new (result i64)))
  (import "x" "j" (func $read (param i32 i32 i32) (result i32)))
  (import "x" "k" (func $unread (param i32) (result i32)))
  (import "x" "l" (func $drop_read (param i32)))
  (import "x" "n" (func $write (param i32 i32 i32) (result i32)))
  (import "x" "o" (func $unwrite (param i32) (result i32)))
  (import "x" "p" (func $drop_write (param i32)))
  (import "x" "q" (func $take (param i32 i32 i32) (result i32)))
  (import "x" "r" (func $untake (param i32) (result i32)))
  (import "x" "s" (func $drop_take (param i32)))
  (import "x" "t" (func $end (param i32 i32) (result i32)))
  (import "x" "u" (func $drop_end (param i32)))
  (import "x" "v" (func $new_set (result i32)))
  (import "x" "w" (func $join (param i32 i32)))
  (import "x" "x" (func $events (param i32 i32) (result i32)))
  (import "x" "y" (func $look (param i32 i32) (result i32)))
  (import "x" "z" (func $yield (result i32)))
  (import "x" "A" (func $until (param i64) (result i32)))
  (import "x" "B" (func $cancel (param i32) (result i32)))
  (import "x" "C" (func $drop_task (param i32)))
  ;; One set for all that `next` waits for, and one for a future alone.
  (global $set (mut i32) (i32.const 0))
  (global $alone (mut i32) (i32.const 0))
  (data (i32.const 48) "\0d\5f\16\69\6e\6b\63\62\71\6f\20\68\67\5a\05")

  ;; The bytes of a handle. The memory grows as far as they need.
  (func $slot (param $handle i32) (result i32)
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

  ;; What a function said at a place: 0, or the number for its reason.
  (func $reason (param $at i32) (result i32)
    (if (result i32) (i32.load8_u (local.get $at))
      (then
        (i32.sub (i32.const 0)
          (i32.load8_u offset=48 (i32.load8_u offset=4 (local.get $at)))))
      (else (i32.const 0))))

  ;; The next event of a handle belongs to this end. A handle is in the set only as long as
  ;; `next` can wait for it, since the host stops nothing that is there.
  (func $watch (param $handle i32) (param $at i32)
    (i32.store offset=16 (local.get $at) (local.get $handle))
    (i32.store (call $slot (local.get $handle)) (local.get $at))
    (call $join (local.get $handle) (call $events_of)))

  (func $events_of (result i32)
    (if (i32.eqz (global.get $set)) (then (global.set $set (call $new_set))))
    (global.get $set))

  (func $sends (param $at i32) (result i32)
    (i32.and (local.get $at) (i32.const 8)))

  ;; Whether an end that hears has connections in its stream and not bytes.
  (func $is_port (param $at i32) (result i32)
    (i32.eqz (i32.load offset=8 (local.get $at))))

  (func $drop (param $at i32)
    (if (call $sends (local.get $at))
      (then (call $drop_write (i32.load (local.get $at))))
      (else
        (if (call $is_port (local.get $at))
          (then (call $drop_take (i32.load (local.get $at))))
          (else (call $drop_read (i32.load (local.get $at))))))))

  ;; The host has closed the stream of an end. Its future says why, and that stays.
  (func $over (param $at i32)
    (local $future i32) (local $why i32)
    (local.set $why (i32.const -5))
    (local.set $future (i32.load offset=4 (local.get $at)))
    (call $drop (local.get $at))
    (i32.store (local.get $at) (i32.const -1))
    (if (local.get $future)
      (then
        (if (i32.eq (call $end (local.get $future) (i32.const 8)) (i32.const -1))
          (then
            (if (i32.eqz (global.get $alone)) (then (global.set $alone (call $new_set))))
            (call $join (local.get $future) (global.get $alone))
            (drop (call $events (global.get $alone) (i32.const 0)))))
        (call $drop_end (local.get $future))
        (local.set $why (call $reason (i32.const 8)))
        ;; Nobody hears any more what this end sends.
        (if (i32.eqz (local.get $why))
          (then
            (local.set $why
              (i32.mul (i32.shr_u (call $sends (local.get $at)) (i32.const 3))
                (i32.const -32)))))))
    (i32.store offset=4 (local.get $at) (local.get $why)))

  ;; Nothing comes to an end or goes from it any more. The answer is what has come or gone
  ;; until then.
  (func $stop (param $at i32) (result i32)
    (if (result i32) (call $sends (local.get $at))
      (then (call $unwrite (i32.load (local.get $at))))
      (else
        (if (result i32) (call $is_port (local.get $at))
          (then (call $untake (i32.load (local.get $at))))
          (else (call $unread (i32.load (local.get $at))))))))

  ;; Use the stream of an end without a wait for the host.
  (func $move (param $at i32) (param $from i32) (param $count i32) (result i32)
    (local $given i32)
    (if (i32.eq (i32.load (local.get $at)) (i32.const -1))
      (then (return (i32.load offset=4 (local.get $at)))))
    (if (i32.load offset=16 (local.get $at)) (then (return (i32.const -11))))
    (local.set $given (call $ask (local.get $at) (local.get $from) (local.get $count)))
    (if (i32.eq (local.get $given) (i32.const -1))
      (then (local.set $given (call $stop (local.get $at)))))
    (if (i32.eq (i32.and (local.get $given) (i32.const 15)) (i32.const 1))
      (then
        (call $over (local.get $at))
        (if (i32.lt_u (local.get $given) (i32.const 16))
          (then (return (i32.load offset=4 (local.get $at)))))))
    (select
      (local.tee $given (i32.shr_u (local.get $given) (i32.const 4)))
      (i32.const -11)
      (local.get $given)))

  (func $ask (param $at i32) (param $from i32) (param $count i32) (result i32)
    (local $stream i32)
    (local.set $stream (i32.load (local.get $at)))
    (if (result i32) (call $sends (local.get $at))
      (then (call $write (local.get $stream) (local.get $from) (local.get $count)))
      (else
        (if (result i32) (call $is_port (local.get $at))
          (then (call $take (local.get $stream) (local.get $from) (local.get $count)))
          (else (call $read (local.get $stream) (local.get $from) (local.get $count)))))))

  ;; The two ends of a socket that is connected.
  (func $open (param $socket i32)
    (local $at i32) (local $both i64)
    (local.set $at (call $slot (local.get $socket)))
    (local.set $both (call $new))
    (i32.store offset=8 (local.get $at)
      (i32.wrap_i64 (i64.shr_u (local.get $both) (i64.const 32))))
    (i32.store offset=12 (local.get $at)
      (call $send (local.get $socket) (i32.wrap_i64 (local.get $both))))
    (i32.store offset=16 (local.get $at) (i32.const 0))
    (i32.store offset=24 (local.get $at) (i32.const 0))
    (call $receive (local.get $socket) (local.get $at)))

  ;; Listen at a port of an address, whose first number is in the lowest byte.
  (func (export "0") (param $port i32) (param $host i32) (result i32)
    (local $socket i32) (local $why i32)
    (call $create (i32.const 0) (i32.const 8))
    (if (local.tee $why (call $reason (i32.const 8))) (then (return (local.get $why))))
    (local.set $socket (i32.load offset=12 (i32.const 0)))
    (call $bind (local.get $socket) (i32.const 0) (local.get $port)
      (i32.and (local.get $host) (i32.const 255))
      (i32.and (i32.shr_u (local.get $host) (i32.const 8)) (i32.const 255))
      (i32.and (i32.shr_u (local.get $host) (i32.const 16)) (i32.const 255))
      (i32.shr_u (local.get $host) (i32.const 24))
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)
      (i32.const 8))
    (if (i32.eqz (local.tee $why (call $reason (i32.const 8))))
      (then
        (call $listen (local.get $socket) (i32.const 8))
        (local.set $why (call $reason (i32.const 8)))))
    (if (local.get $why)
      (then
        (call $drop_socket (local.get $socket))
        (return (local.get $why))))
    (local.set $port (call $slot (local.get $socket)))
    (i32.store (local.get $port) (i32.load offset=12 (i32.const 0)))
    (i32.store offset=4 (local.get $port) (i32.const 0))
    (i32.store offset=8 (local.get $port) (i32.const 0))
    (i32.store offset=16 (local.get $port) (i32.const 0))
    (local.get $socket))

  ;; Call a port. The number is there at once, and the next function says when it is connected.
  (func (export "1") (param $port i32) (param $host i32) (result i32)
    (local $socket i32) (local $at i32)
    (call $create (i32.const 0) (i32.const 8))
    (if (local.tee $at (call $reason (i32.const 8))) (then (return (local.get $at))))
    (local.set $socket (i32.load offset=12 (i32.const 0)))
    (local.set $at (call $slot (local.get $socket)))
    (i32.store (local.get $at) (local.get $socket))
    (i32.store offset=4 (local.get $at) (i32.const 0))
    (i32.store offset=8 (local.get $at) (local.get $port))
    (i32.store offset=10 align=2 (local.get $at) (local.get $host))
    (i32.store offset=36 (local.get $at) (i32.const 0))
    (local.set $port
      (i32.shr_u
        (call $connect (local.get $at) (i32.add (local.get $at) (i32.const 40)))
        (i32.const 4)))
    (if (local.get $port)
      (then (call $watch (local.get $port) (i32.add (local.get $at) (i32.const 20)))))
    (local.get $socket))

  ;; Whether the host has made the connection. It has two ends then.
  (func (export "2") (param $socket i32) (result i32)
    (local $at i32) (local $why i32)
    (local.set $at (call $slot (local.get $socket)))
    (if (i32.load offset=36 (local.get $at)) (then (return (i32.const -11))))
    (if (local.tee $why (call $reason (i32.add (local.get $at) (i32.const 40))))
      (then
        (call $drop_socket (local.get $socket))
        (return (local.get $why))))
    (call $open (local.get $socket))
    (local.get $socket))

  ;; The next caller of a port.
  (func (export "3") (param $socket i32) (result i32)
    (local $given i32)
    (local.set $given
      (call $move (call $slot (local.get $socket)) (i32.const 8) (i32.const 1)))
    (if (i32.eq (local.get $given) (i32.const 1))
      (then
        (call $open (local.tee $given (i32.load offset=8 (i32.const 0))))))
    (local.get $given))

  ;; Bytes that have come, of which none is the end, and bytes to send. The answer says how
  ;; many.
  (func (export "4") (param $socket i32) (param $to i32) (param $count i32) (result i32)
    (call $move (call $slot (local.get $socket)) (local.get $to) (local.get $count)))
  (func (export "5") (param $socket i32) (param $from i32) (param $count i32) (result i32)
    (call $move (i32.add (call $slot (local.get $socket)) (i32.const 8))
      (local.get $from) (local.get $count)))

  ;; The number of the port of a socket.
  (func (export "6") (param $socket i32) (result i32)
    (call $address (local.get $socket) (i32.const 8))
    (if (i32.eqz (local.tee $socket (call $reason (i32.const 8))))
      (then (local.set $socket (i32.load16_u offset=16 (i32.const 0)))))
    (local.get $socket))

  ;; What to wait for before one asks again: 0 if one can at once. WHICH is 0 for what comes, 1
  ;; for room to send and 2 for the connection itself.
  (func (export "7") (param $socket i32) (param $which i32) (result i32)
    (local $given i32)
    (local.set $socket (call $slot (local.get $socket)))
    (if (i32.eq (local.get $which) (i32.const 2))
      (then (return (i32.load offset=36 (local.get $socket)))))
    (local.set $socket
      (i32.add (local.get $socket) (i32.shl (local.get $which) (i32.const 3))))
    (if (i32.eq (i32.load (local.get $socket)) (i32.const -1))
      (then (return (i32.const 0))))
    (if (i32.eqz (i32.load offset=16 (local.get $socket)))
      (then
        ;; Nothing moves here. The host only says when something can.
        (local.set $given (call $ask (local.get $socket) (i32.const 0) (i32.const 0)))
        (if (i32.ne (local.get $given) (i32.const -1))
          (then
            (if (i32.eq (i32.and (local.get $given) (i32.const 15)) (i32.const 1))
              (then (call $over (local.get $socket))))
            (return (i32.const 0))))
        (call $watch (i32.load (local.get $socket)) (local.get $socket))))
    (i32.load (local.get $socket)))

  ;; End a task of the host that is not over.
  (func $give_up (param $task i32)
    (call $join (local.get $task) (i32.const 0))
    (drop (call $cancel (local.get $task)))
    (call $drop_task (local.get $task)))

  ;; Nobody waits for that any more. A connection that the host still makes ends with it.
  (func $forget (export "8") (param $socket i32) (param $which i32)
    (local $at i32)
    (local.set $at
      (i32.add (call $slot (local.get $socket)) (i32.shl (local.get $which) (i32.const 3))))
    (if (i32.eq (local.get $which) (i32.const 2))
      (then
        ;; The place of the task lies 36 bytes behind the start, which is 20 behind here.
        (if (local.tee $at (i32.load offset=20 (local.get $at)))
          (then (call $give_up (local.get $at))))
        (call $drop_socket (local.get $socket))
        (return)))
    (if (i32.load offset=16 (local.get $at))
      (then
        (call $join (i32.load (local.get $at)) (i32.const 0))
        (i32.store offset=16 (local.get $at) (i32.const 0))
        (if (i32.eq (i32.and (call $stop (local.get $at)) (i32.const 15)) (i32.const 1))
          (then (call $over (local.get $at)))))))

  ;; Wait until something has an event or the clock shows a time, and give the handle of the
  ;; event, or 0. With the time 0 this looks only for what is there already, and with one that
  ;; is over the host can go on before. A time from 2^61 on never comes.
  (func (export "9") (param $when i64) (result i32)
    (local $timer i32) (local $event i32) (local $at i32)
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
    (if (i32.eqz (local.get $event)) (then (return (i32.const 0))))
    (local.set $timer (i32.load (i32.const 0)))
    (local.set $at (i32.load (call $slot (local.get $timer))))
    (i32.store offset=16 (local.get $at) (i32.const 0))
    (if (i32.eq (local.get $event) (i32.const 1))
      (then (call $drop_task (local.get $timer)))
      (else
        (call $join (local.get $timer) (i32.const 0))
        (if (i32.eq (i32.and (i32.load offset=4 (i32.const 0)) (i32.const 15)) (i32.const 1))
          (then (call $over (local.get $at))))))
    (local.get $timer))

  ;; Give a connection or a port back.
  (func (export ":") (param $socket i32)
    (local $at i32)
    (call $forget (local.get $socket) (i32.const 0))
    (call $close (local.tee $at (call $slot (local.get $socket))))
    (if (i32.eqz (call $is_port (local.get $at)))
      (then
        (call $forget (local.get $socket) (i32.const 1))
        (call $close (i32.add (local.get $at) (i32.const 8)))))
    (call $drop_socket (local.get $socket)))
  (func $close (param $at i32)
    (if (i32.ne (i32.load (local.get $at)) (i32.const -1))
      (then
        (call $drop (local.get $at))
        (if (i32.load offset=4 (local.get $at))
          (then (call $drop_end (i32.load offset=4 (local.get $at)))))))))
