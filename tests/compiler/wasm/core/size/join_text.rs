#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize, x: u32) -> u32 {
    seen(
        alloc::format!(
            "{}={};",
            core::str::from_utf8_unchecked(core::slice::from_raw_parts(p, n)),
            x
        )
        .as_bytes(),
    )
}
