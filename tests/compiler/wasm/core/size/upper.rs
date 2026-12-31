#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize) -> u32 {
    seen(
        core::str::from_utf8_unchecked(core::slice::from_raw_parts(p, n))
            .to_ascii_uppercase()
            .as_bytes(),
    )
}
