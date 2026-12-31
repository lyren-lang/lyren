#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(n: u32) -> u32 {
    let mut v = alloc::vec::Vec::new();
    let mut i = n;
    while i > 0 {
        v.push(i);
        i -= 1
    }
    v.iter().fold(0u32, |a, b| a.wrapping_add(*b))
}
