;; `monotonic_clock_wait_until` for WASI 0.2: sleep until the clock shows a time. The host
;; gives an event for that, which goes back to it at once.
(module
  (import "x" "s" (func $event_at (param i64) (result i32)))
  (import "x" "b" (func $block (param i32)))
  (import "x" "d" (func $drop (param i32)))
  (func (export "v") (param $time i64)
    (local $event i32)
    (local.set $event (call $event_at (local.get $time)))
    (call $block (local.get $event))
    (call $drop (local.get $event))))
