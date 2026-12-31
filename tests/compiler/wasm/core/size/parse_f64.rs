#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize) -> f64 {
    core::str::from_utf8_unchecked(core::slice::from_raw_parts(p, n))
        .parse::<f64>()
        .unwrap_or(0.0)
}
