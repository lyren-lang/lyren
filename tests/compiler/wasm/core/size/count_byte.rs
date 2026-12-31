#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize) -> u32 {
    let mut c = 0;
    for &b in core::slice::from_raw_parts(p, n) {
        if b == 10 {
            c += 1
        }
    }
    c
}
