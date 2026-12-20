// Poll only the selected function key. No keyboard events are recorded.
#[cfg(windows)]
fn reader(n: i32) -> impl Fn() -> bool {
    #[link(name = "user32")]
    extern "system" {
        fn GetAsyncKeyState(key: i32) -> i16;
    }
    move || unsafe { GetAsyncKeyState(0x6f + n) < 0 }
}
#[cfg(target_os = "linux")]
fn reader(n: i32) -> impl Fn() -> bool {
    #[link(name = "libX11.so.6", kind = "dylib", modifiers = "+verbatim")]
    extern "C" {
        fn XOpenDisplay(name: *const u8) -> *mut u8;
        fn XKeysymToKeycode(d: *mut u8, k: usize) -> u8;
        fn XQueryKeymap(d: *mut u8, map: *mut u8) -> i32;
    }
    let display = unsafe { XOpenDisplay(std::ptr::null()) };
    assert!(!display.is_null());
    let key = unsafe { XKeysymToKeycode(display, 0xffbd + n as usize) };
    assert!(key > 0);
    move || {
        let mut keys = [0u8; 32];
        unsafe {
            XQueryKeymap(display, keys.as_mut_ptr());
        }
        keys[(key / 8) as usize] & (1 << (key % 8)) != 0
    }
}
pub fn run() {
    let n = std::env::args().nth(2).unwrap().parse().unwrap();
    assert!((6..=10).contains(&n));
    let down = reader(n);
    let mut previous = false;
    let mut armed = false;
    loop {
        let pressed = down();
        armed |= !pressed;
        if armed && pressed != previous {
            println!("{}", pressed as u8);
            previous = pressed;
        }
        std::thread::sleep(std::time::Duration::from_millis(12));
    }
}
