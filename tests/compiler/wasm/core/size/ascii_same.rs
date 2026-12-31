#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize, q: *const u8, m: usize) -> bool {
    let a = core::slice::from_raw_parts(p, n);
    let b = core::slice::from_raw_parts(q, m);
    a.eq_ignore_ascii_case(b)
}
