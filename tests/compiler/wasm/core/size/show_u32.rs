#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(n: u32) -> u32 {
    seen(alloc::format!("{}", n).as_bytes())
}
