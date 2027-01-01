;; The same as slow_files_3.wat for WASI 0.2, whose files have an input-stream. Of the letters
;; only `n` means something, a file that is not there. The host alone makes the error of a
;; stream, and does so if the standard input is a folder.
(component
  (import "wasi:io/streams@0.2.0" (instance $streams
    (export "input-stream" (type (sub resource)))))
  (alias export $streams "input-stream" (type $input-stream))
  (import "wasi:cli/stdin@0.2.0" (instance $stdin
    (alias outer 1 $input-stream (type $s0))
    (export "input-stream" (type $s (eq $s0)))
    (export "get-stdin" (func (result (own $s))))))

  (type $descriptor (resource (rep i32)))
  (type $error (enum "access" "would-block" "already" "bad-descriptor" "busy" "deadlock"
    "quota" "exist" "file-too-large" "illegal-byte-sequence" "in-progress" "interrupted"
    "invalid" "io" "is-directory" "loop" "too-many-links" "message-size" "name-too-long"
    "no-device" "no-entry" "no-lock" "insufficient-memory" "insufficient-space"
    "not-directory" "not-empty" "not-recoverable" "unsupported" "no-tty" "no-such-device"
    "overflow" "not-permitted" "pipe" "read-only" "invalid-seek" "text-file-busy"
    "cross-device"))
  (type $path-flags (flags "symlink-follow"))
  (type $open-flags (flags "create" "directory" "exclusive" "truncate"))
  (type $flags (flags "read" "write" "file-integrity-sync" "data-integrity-sync"
    "requested-write-sync" "mutate-directory"))
  (type $kind (enum "unknown" "block-device" "character-device" "directory" "fifo"
    "symbolic-link" "regular-file" "socket"))
  (type $instant (record (field "seconds" u64) (field "nanoseconds" u32)))
  (type $time (option $instant))
  (type $stat (record (field "type" $kind) (field "link-count" u64) (field "size" u64)
    (field "data-access-timestamp" $time) (field "data-modification-timestamp" $time)
    (field "status-change-timestamp" $time)))
  (type $open-result (result (own $descriptor) (error $error)))
  (type $stat-result (result $stat (error $error)))
  (type $kind-result (result $kind (error $error)))
  (type $read-result (result (own $input-stream) (error $error)))

  ;; 0 is for answers, 128 a folder and its name.
  (core module $memory
    (memory (export "m") 1)
    (data (i32.const 128) "\00\00\00\00\8c\00\00\00\01\00\00\00/")
    (func (export "a") (param i32 i32 i32 i32) (result i32) (i32.const 1024)))
  (core instance $memory (instantiate $memory))
  (alias core export $memory "m" (core memory $m))
  (alias core export $memory "a" (core func $alloc))
  (core func $new (canon resource.new $descriptor))
  (core func $input (canon lower (func $stdin "get-stdin")))
  (core module $files
    (import "x" "m" (memory 1))
    (import "x" "new" (func $new (param i32) (result i32)))
    (import "x" "input" (func $input (result i32)))
    (func (export "folders") (result i32)
      (i32.store (i32.const 128) (call $new (i32.const 0)))
      (i32.store (i32.const 0) (i32.const 128))
      (i32.store (i32.const 4) (i32.const 1))
      (i32.const 0))
    (func (export "open") (param i32 i32) (param $path i32) (param i32 i32 i32) (result i32)
      (i32.store (i32.const 0) (i32.const 0))
      (i32.store (i32.const 4) (call $new (i32.load8_u (local.get $path))))
      (i32.const 0))
    ;; A program asks for the size and can do without it.
    (func (export "stat") (param i32 i32 i32 i32) (result i32)
      (i32.store (i32.const 0) (i32.const 1))
      (i32.store (i32.const 8) (i32.const 27))
      (i32.const 0))
    (func (export "kind") (param i32) (result i32)
      (i32.store (i32.const 0) (i32.const 1536))
      (i32.const 0))
    (func (export "read") (param $file i32) (param i64) (result i32)
      (i32.store (i32.const 0) (i32.eq (local.get $file) (i32.const 110)))
      (i32.store (i32.const 4)
        (if (result i32) (i32.load (i32.const 0))
          (then (i32.const 20))
          (else (call $input))))
      (i32.const 0)))
  (core instance $files (instantiate $files (with "x" (instance
    (export "m" (memory $m))
    (export "new" (func $new))
    (export "input" (func $input))))))
  (type $open-type (func (param "self" (borrow $descriptor))
    (param "path-flags" $path-flags) (param "path" string) (param "open-flags" $open-flags)
    (param "flags" $flags) (result $open-result)))
  (type $stat-type (func (param "self" (borrow $descriptor))
    (param "path-flags" $path-flags) (param "path" string) (result $stat-result)))
  (type $kind-type (func (param "self" (borrow $descriptor)) (result $kind-result)))
  (type $read-type (func (param "self" (borrow $descriptor)) (param "offset" u64)
    (result $read-result)))
  (type $folders-type (func (result (list (tuple (own $descriptor) string)))))
  (func $open (type $open-type)
    (canon lift (core func $files "open") (memory $m) (realloc $alloc)))
  (func $stat (type $stat-type)
    (canon lift (core func $files "stat") (memory $m) (realloc $alloc)))
  (func $kind (type $kind-type) (canon lift (core func $files "kind") (memory $m)))
  (func $read (type $read-type) (canon lift (core func $files "read") (memory $m)))
  (func $folders (type $folders-type)
    (canon lift (core func $files "folders") (memory $m)))

  ;; An interface has names for its types, and only the exports of a component give some. So
  ;; this one takes each type and function and exports it again under its name.
  (component $named
    (import "stream" (type $t0 (sub resource)))
    (import "input-stream" (type $t1 (eq $t0)))
    (import "descriptor" (type $t2 (sub resource)))
    (type $t3 (borrow $t2))
    (type $t4 (flags "symlink-follow"))
    (import "path-flags" (type $t5 (eq $t4)))
    (type $t6 (flags "create" "directory" "exclusive" "truncate"))
    (import "open-flags" (type $t7 (eq $t6)))
    (type $t8
      (flags "read" "write" "file-integrity-sync" "data-integrity-sync"
      "requested-write-sync" "mutate-directory"))
    (import "descriptor-flags" (type $t9 (eq $t8)))
    (type $t10 (own $t2))
    (type $t11
      (enum "access" "would-block" "already" "bad-descriptor" "busy" "deadlock" "quota"
      "exist" "file-too-large" "illegal-byte-sequence" "in-progress" "interrupted"
      "invalid" "io" "is-directory" "loop" "too-many-links" "message-size" "name-too-long"
      "no-device" "no-entry" "no-lock" "insufficient-memory" "insufficient-space"
      "not-directory" "not-empty" "not-recoverable" "unsupported" "no-tty" "no-such-device"
      "overflow" "not-permitted" "pipe" "read-only" "invalid-seek" "text-file-busy"
      "cross-device"))
    (import "error-code" (type $t12 (eq $t11)))
    (type $t13 (result $t10 (error $t12)))
    (type $t14 (func (param "self" $t3) (param "path-flags" $t5) (param "path" string)
      (param "open-flags" $t7) (param "flags" $t9) (result $t13)))
    (import "open-at" (func $open-at (type $t14)))
    (type $t15
      (enum "unknown" "block-device" "character-device" "directory" "fifo" "symbolic-link"
      "regular-file" "socket"))
    (import "descriptor-type" (type $t16 (eq $t15)))
    (type $t17 (record (field "seconds" u64) (field "nanoseconds" u32)))
    (import "datetime" (type $t18 (eq $t17)))
    (type $t19 (option $t18))
    (type $t20 (record (field "type" $t16) (field "link-count" u64) (field "size" u64)
      (field "data-access-timestamp" $t19) (field "data-modification-timestamp" $t19)
      (field "status-change-timestamp" $t19)))
    (import "descriptor-stat" (type $t21 (eq $t20)))
    (type $t22 (result $t21 (error $t12)))
    (type $t23 (func (param "self" $t3) (param "path-flags" $t5) (param "path" string)
      (result $t22)))
    (import "stat-at" (func $stat-at (type $t23)))
    (type $t24 (result $t16 (error $t12)))
    (type $t25 (func (param "self" $t3) (result $t24)))
    (import "get-type" (func $get-type (type $t25)))
    (type $t26 (own $t1))
    (type $t27 (result $t26 (error $t12)))
    (type $t28 (func (param "self" $t3) (param "offset" u64) (result $t27)))
    (import "read-via-stream" (func $read-via-stream (type $t28)))
    (export $u0 "stream" (type $t0))
    (export $u1 "input-stream" (type $u0))
    (export $u2 "descriptor" (type $t2))
    (type $u3 (borrow $u2))
    (type $u4 (flags "symlink-follow"))
    (export $u5 "path-flags" (type $u4))
    (type $u6 (flags "create" "directory" "exclusive" "truncate"))
    (export $u7 "open-flags" (type $u6))
    (type $u8
      (flags "read" "write" "file-integrity-sync" "data-integrity-sync"
      "requested-write-sync" "mutate-directory"))
    (export $u9 "descriptor-flags" (type $u8))
    (type $u10 (own $u2))
    (type $u11
      (enum "access" "would-block" "already" "bad-descriptor" "busy" "deadlock" "quota"
      "exist" "file-too-large" "illegal-byte-sequence" "in-progress" "interrupted"
      "invalid" "io" "is-directory" "loop" "too-many-links" "message-size" "name-too-long"
      "no-device" "no-entry" "no-lock" "insufficient-memory" "insufficient-space"
      "not-directory" "not-empty" "not-recoverable" "unsupported" "no-tty" "no-such-device"
      "overflow" "not-permitted" "pipe" "read-only" "invalid-seek" "text-file-busy"
      "cross-device"))
    (export $u12 "error-code" (type $u11))
    (type $u13 (result $u10 (error $u12)))
    (type $u14 (func (param "self" $u3) (param "path-flags" $u5) (param "path" string)
      (param "open-flags" $u7) (param "flags" $u9) (result $u13)))
    (export "[method]descriptor.open-at" (func $open-at) (func (type $u14)))
    (type $u15
      (enum "unknown" "block-device" "character-device" "directory" "fifo" "symbolic-link"
      "regular-file" "socket"))
    (export $u16 "descriptor-type" (type $u15))
    (type $u17 (record (field "seconds" u64) (field "nanoseconds" u32)))
    (export $u18 "datetime" (type $u17))
    (type $u19 (option $u18))
    (type $u20 (record (field "type" $u16) (field "link-count" u64) (field "size" u64)
      (field "data-access-timestamp" $u19) (field "data-modification-timestamp" $u19)
      (field "status-change-timestamp" $u19)))
    (export $u21 "descriptor-stat" (type $u20))
    (type $u22 (result $u21 (error $u12)))
    (type $u23 (func (param "self" $u3) (param "path-flags" $u5) (param "path" string)
      (result $u22)))
    (export "[method]descriptor.stat-at" (func $stat-at) (func (type $u23)))
    (type $u24 (result $u16 (error $u12)))
    (type $u25 (func (param "self" $u3) (result $u24)))
    (export "[method]descriptor.get-type" (func $get-type) (func (type $u25)))
    (type $u26 (own $u1))
    (type $u27 (result $u26 (error $u12)))
    (type $u28 (func (param "self" $u3) (param "offset" u64) (result $u27)))
    (export "[method]descriptor.read-via-stream" (func $read-via-stream) (func
      (type $u28))))
  (instance $fs (instantiate $named
    (with "stream" (type $input-stream))
    (with "input-stream" (type $input-stream))
    (with "descriptor" (type $descriptor))
    (with "path-flags" (type $path-flags))
    (with "open-flags" (type $open-flags))
    (with "descriptor-flags" (type $flags))
    (with "error-code" (type $error))
    (with "open-at" (func $open))
    (with "descriptor-type" (type $kind))
    (with "datetime" (type $instant))
    (with "descriptor-stat" (type $stat))
    (with "stat-at" (func $stat))
    (with "get-type" (func $kind))
    (with "read-via-stream" (func $read))))
  (export $types "wasi:filesystem/types@0.2.0" (instance $fs))
  (alias export $types "descriptor" (type $shown))
  (component $opened
    (import "d" (type $d (sub resource)))
    (import "f" (func $f (result (list (tuple (own $d) string)))))
    (export $shown "descriptor" (type $d))
    (export "get-directories" (func $f)
      (func (result (list (tuple (own $shown) string))))))
  (instance $preopens
    (instantiate $opened (with "d" (type $shown)) (with "f" (func $folders))))
  (export "wasi:filesystem/preopens@0.2.0" (instance $preopens)))
