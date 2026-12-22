// Prints the title of Spotify's main window, which names the song while one is playing.
// No other window titles leave this process.
use std::ffi::c_void;

type Handle = *mut c_void;
#[link(name = "user32")]
extern "system" {
    fn EnumWindows(each: extern "system" fn(Handle, isize) -> i32, data: isize) -> i32;
    fn GetWindowTextW(window: Handle, text: *mut u16, size: i32) -> i32;
    fn GetClassNameW(window: Handle, text: *mut u16, size: i32) -> i32;
    fn GetWindowThreadProcessId(window: Handle, process: *mut u32) -> u32;
}
#[link(name = "kernel32")]
extern "system" {
    fn OpenProcess(access: u32, inherit: i32, process: u32) -> Handle;
    fn QueryFullProcessImageNameW(
        process: Handle,
        flags: u32,
        path: *mut u16,
        size: *mut u32,
    ) -> i32;
    fn CloseHandle(handle: Handle) -> i32;
}
const QUERY_LIMITED_INFORMATION: u32 = 0x1000;

fn read(window: Handle, get: unsafe extern "system" fn(Handle, *mut u16, i32) -> i32) -> String {
    let mut text = [0u16; 512];
    let size = unsafe { get(window, text.as_mut_ptr(), text.len() as i32) };
    String::from_utf16_lossy(&text[..size.max(0) as usize])
}
fn program(window: Handle) -> String {
    let mut id = 0;
    let mut path = [0u16; 1024];
    let mut size = path.len() as u32;
    unsafe {
        GetWindowThreadProcessId(window, &mut id);
        let process = OpenProcess(QUERY_LIMITED_INFORMATION, 0, id);
        if process.is_null() {
            return String::new();
        }
        if QueryFullProcessImageNameW(process, 0, path.as_mut_ptr(), &mut size) == 0 {
            size = 0;
        }
        CloseHandle(process);
    }
    let path = String::from_utf16_lossy(&path[..size as usize]);
    path.rsplit('\\').next().unwrap_or("").to_lowercase()
}
extern "system" fn each(window: Handle, found: isize) -> i32 {
    if !read(window, GetClassNameW).starts_with("Chrome_WidgetWin_") {
        return 1;
    }
    let title = read(window, GetWindowTextW);
    if !title.contains(" - ") || program(window) != "spotify.exe" {
        return 1;
    }
    // The pointer comes from run(), which waits for this call.
    unsafe { *(found as *mut String) = title };
    0
}
pub fn run() {
    let mut title = String::new();
    unsafe { EnumWindows(each, &mut title as *mut String as isize) };
    println!("{}", serde_json::json!({ "title": title }));
}
