#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize) -> u32 {
    let mut t = [0u32; 256];
    let mut i = 0;
    while i < 256 {
        let mut c = i as u32;
        let mut k = 0;
        while k < 8 {
            c = if c & 1 != 0 {
                0xedb88320 ^ (c >> 1)
            } else {
                c >> 1
            };
            k += 1
        }
        t[i] = c;
        i += 1
    }
    let mut h = !0u32;
    for &b in core::slice::from_raw_parts(p, n) {
        h = t[((h ^ b as u32) & 255) as usize] ^ (h >> 8)
    }
    !h
}
