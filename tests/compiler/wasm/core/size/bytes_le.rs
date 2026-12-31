#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *mut u8, n: usize, x: u64) -> () {
    let s = core::slice::from_raw_parts_mut(p, n);
    if n >= 8 {
        let b = x.to_le_bytes();
        s[0] = b[0];
        s[7] = b[7];
    }
}
