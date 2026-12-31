#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(n: u32) -> u32 {
    (0..n)
        .map(|i| i + 1)
        .collect::<alloc::vec::Vec<u32>>()
        .into_iter()
        .map(|x| x.wrapping_mul(3))
        .collect::<alloc::vec::Vec<u32>>()
        .into_iter()
        .fold(0, |a, b| a.wrapping_add(b))
}
