#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize, q: *const u8, m: usize) -> usize {
    let b = core::str::from_utf8_unchecked(core::slice::from_raw_parts(q, m));
    core::str::from_utf8_unchecked(core::slice::from_raw_parts(p, n))
        .find(b)
        .unwrap_or(usize::MAX)
}
