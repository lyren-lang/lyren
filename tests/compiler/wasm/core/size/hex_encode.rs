#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize) -> u32 {
    let mut o = alloc::vec::Vec::with_capacity(n * 2);
    for &b in core::slice::from_raw_parts(p, n) {
        o.push(b"0123456789abcdef"[(b >> 4) as usize]);
        o.push(b"0123456789abcdef"[(b & 15) as usize])
    }
    seen(&o)
}
