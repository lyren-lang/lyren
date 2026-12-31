#![no_std]
include!("prelude.rs");

#[no_mangle]
pub unsafe extern "C" fn run(p: *const u8, n: usize) -> u32 {
    let t = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut o = alloc::vec::Vec::new();
    for q in core::slice::from_raw_parts(p, n).chunks(3) {
        let v = (q[0] as u32) << 16
            | (*q.get(1).unwrap_or(&0) as u32) << 8
            | *q.get(2).unwrap_or(&0) as u32;
        o.push(t[(v >> 18) as usize & 63]);
        o.push(t[(v >> 12) as usize & 63]);
        o.push(if q.len() > 1 {
            t[(v >> 6) as usize & 63]
        } else {
            61
        });
        o.push(if q.len() > 2 { t[v as usize & 63] } else { 61 });
    }
    seen(&o)
}
