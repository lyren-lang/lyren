#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize, q: *const u8, m: usize) -> bool {
    let b = core::slice::from_raw_parts(q, m);
    core::slice::from_raw_parts(p, n).starts_with(b)
}
