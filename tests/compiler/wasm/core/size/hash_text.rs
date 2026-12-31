#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize) -> u64 {
    let mut h = 0xcbf29ce484222325u64;
    for &b in core::slice::from_raw_parts(p, n) {
        h = (h ^ b as u64).wrapping_mul(0x100000001b3)
    }
    h
}
