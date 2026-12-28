;; `send` of the program: it puts the bytes into the page and has them flushed. They have
;; left the program when the call comes back. The answer is the count, or the number of Linux
;; for the reason of a failure below 0: EBADF for a stream that nobody has, EPIPE for one
;; that the host has closed and EIO for any other.
;;
;;   0     whether the flush failed
;;   4     why it did, which is 1 for a closed stream
;;   28    the standard output, which is 0 before the first call for it
;;   36    the same for the error output
;;   8192  the bytes
(module
  (import "x" "m" (memory 1))
  (import "x" "o" (func $output (result i32)))
  (import "x" "e" (func $errors (result i32)))
  (import "x" "w" (func $flush (param i32 i32 i32 i32)))
  (func (export "p") (param $at i32) (param $byte i32)
    (i32.store8 offset=8192 (local.get $at) (local.get $byte)))
  (func (export "f") (param $stream i32) (param $count i32) (result i32)
    (if (i32.gt_u (i32.sub (local.get $stream) (i32.const 1)) (i32.const 1))
      (then (return (i32.const -9))))
    (if (i32.eqz (i32.load offset=20 (i32.shl (local.get $stream) (i32.const 3))))
      (then
        (i32.store offset=20 (i32.shl (local.get $stream) (i32.const 3))
          (if (result i32) (i32.eq (local.get $stream) (i32.const 1))
            (then (call $output))
            (else (call $errors))))))
    (call $flush
      (i32.load offset=20 (i32.shl (local.get $stream) (i32.const 3)))
      (i32.const 8192) (local.get $count) (i32.const 0))
    (if (result i32) (i32.load8_u (i32.const 0))
      (then (select (i32.const -32) (i32.const -5) (i32.load8_u offset=4 (i32.const 0))))
      (else (local.get $count)))))
