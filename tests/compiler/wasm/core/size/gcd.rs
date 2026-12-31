#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(mut a: u32, mut b: u32) -> u32 {
    while b != 0 {
        let t = a % b;
        a = b;
        b = t
    }
    a
}
