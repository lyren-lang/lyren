#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(a: u32, b: u32) -> u32 {
    a.checked_pow(b).unwrap_or(0)
}
