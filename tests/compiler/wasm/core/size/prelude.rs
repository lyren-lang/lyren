// What each Rust twin includes: an allocator that only goes up, as a Lyren library has, a
// panic without a message and the answer of a case that makes bytes.
extern crate alloc;

use core::alloc::{GlobalAlloc, Layout};

struct Bump;

static mut USED: usize = 0;

extern "C" {
    static __heap_base: u8;
}

unsafe impl GlobalAlloc for Bump {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        let base = &raw const __heap_base as usize;
        let at = (base + USED + layout.align() - 1) & !(layout.align() - 1);
        if at + layout.size() > base + (1 << 20) {
            return core::ptr::null_mut();
        }
        USED = at + layout.size() - base;
        at as *mut u8
    }
    unsafe fn dealloc(&self, _: *mut u8, _: Layout) {}
}

#[global_allocator]
static HEAP: Bump = Bump;

#[panic_handler]
fn stop(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

#[allow(dead_code)]
fn seen(xs: &[u8]) -> u32 {
    match xs.first() {
        Some(x) => xs.len() as u32 * 256 + *x as u32,
        None => 0,
    }
}
