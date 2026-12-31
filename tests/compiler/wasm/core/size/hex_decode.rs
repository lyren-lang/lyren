#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize) -> u32 {
    let mut o = alloc::vec::Vec::new();
    let d = |c: u8| (c as char).to_digit(16);
    let s = core::slice::from_raw_parts(p, n);
    if n % 2 != 0 {
        return 0;
    }
    for q in s.chunks_exact(2) {
        match (d(q[0]), d(q[1])) {
            (Some(a), Some(b)) => o.push((a * 16 + b) as u8),
            _ => return 0,
        }
    }
    seen(&o)
}
