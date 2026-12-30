// SPDX-License-Identifier: MIT
//! Mở cửa nối MCP của Hardware AI Studio đã cài cho tài khoản này, bằng chính Node.js đi kèm bản cài.
//!
//! Plugin của trợ lý chỉ biết tên lệnh này. Máy người dùng thường không có Node trong PATH, và plugin không biết
//! Node của Studio nằm ở đâu; tệp này nằm trong thư mục của Studio nên biết. Nó không tải, không dò ổ đĩa, không
//! mở cổng, không gọi shell, và không chạy chương trình hay tệp lệnh nào do người gọi đưa. Xem README.md.
use std::env;
use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{exit, Command};

const EXE: &str = if cfg!(windows) { ".exe" } else { "" };
const ROUTES: [&str; 3] = ["claude", "antigravity", "openai"];

fn stop(code: i32, text: &str) -> ! {
    eprintln!("hardware-ai-studio-mcp: {text}");
    exit(code)
}

/// Thư mục gốc của Studio: tệp này luôn nằm ở <gốc>/bin.
fn studio() -> PathBuf {
    let me = env::current_exe().unwrap_or_else(|e| stop(3, &format!("cannot tell where this program is: {e}")));
    match me.parent() {
        Some(bin) if bin.file_name().is_some_and(|n| n == "bin") => bin.parent().map(Path::to_path_buf),
        _ => None,
    }
    .unwrap_or_else(|| stop(3, "this program only works in the bin folder of an installed Hardware AI Studio. Run the Studio installer; do not copy this file elsewhere."))
}

fn good(name: &str) -> bool {
    (1..=120).contains(&name.len()) && !name.starts_with('.') && name.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
}

fn main() {
    let args: Vec<String> = env::args_os().skip(1).map(|a: OsString| a.to_string_lossy().into_owned()).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let route = match args[..] {
        [] => None,
        ["--version"] => return println!("hardware-ai-studio-mcp {}", env!("CARGO_PKG_VERSION")),
        ["--from", name] if ROUTES.contains(&name) => Some(name),
        ["--path", what @ ("status" | "add" | "remove")] => match path::run(&studio().join("bin"), what) {
            Ok(said) => return println!("{said}"),
            Err(why) => stop(1, &why),
        },
        _ => stop(2, "usage: hardware-ai-studio-mcp [--from claude|antigravity|openai] | --version | --path status|add|remove"),
    };
    let home = studio();
    let name = fs::read_to_string(home.join("bin").join("ban.txt")).unwrap_or_default();
    let name = name.trim();
    if !good(name) {
        stop(3, "Hardware AI Studio is not installed for this account. Run its installer, then restart the assistant. / Chưa cài Hardware AI Studio cho tài khoản này. Chạy bộ cài rồi mở lại trợ lý.");
    }
    let kit = home.join("cong-cu").join(name);
    let node = kit.join(format!("node{EXE}"));
    let script = kit.join("bo-cai").join("apps").join("connect").join("mcpb").join("index.mjs");
    for part in [&node, &script] {
        if !part.is_file() {
            stop(3, "the installed Hardware AI Studio is incomplete. Run its installer again. / Bản đã cài thiếu tệp. Chạy lại bộ cài.");
        }
    }
    let mut child = Command::new(&node);
    // Bản cài nào đặt tệp này thì mở đúng bản đó. NODE_OPTIONS có thể nạp mã khác vào Node, nên không chuyển.
    child.arg(&script).env("HARDWARE_STUDIO_HOME", &home).env_remove("NODE_OPTIONS").env_remove("NODE_PATH");
    if let Some(name) = route {
        child.args(["--from", name]);
    }
    exit(hand_over(child));
}

#[cfg(unix)]
fn hand_over(mut child: Command) -> i32 {
    use std::os::unix::process::CommandExt;
    let error = child.exec();
    eprintln!("hardware-ai-studio-mcp: {error}");
    3
}

#[cfg(windows)]
fn hand_over(mut child: Command) -> i32 {
    job::hold();
    match child.status() {
        Ok(status) => status.code().unwrap_or(1),
        // Chính sách của máy hoặc chương trình diệt vi-rút chặn: nói nguyên văn, không tìm đường khác.
        Err(error) => {
            eprintln!("hardware-ai-studio-mcp: Windows did not start the installed node.exe: {error}");
            3
        }
    }
}

/// Tệp này bị trợ lý dừng đột ngột thì các tiến trình nó mở cũng dừng, không ở lại giữ kho.
#[cfg(windows)]
mod job {
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};

    #[repr(C)]
    #[derive(Default)]
    struct Limits {
        per_process: i64,
        per_job: i64,
        flags: u32,
        min_set: usize,
        max_set: usize,
        active: u32,
        affinity: usize,
        priority: u32,
        scheduling: u32,
        io: [u64; 6],
        process_memory: usize,
        job_memory: usize,
        peak_process: usize,
        peak_job: usize,
    }
    const KILL_ON_CLOSE: u32 = 0x2000;
    const EXTENDED: i32 = 9;

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateJobObjectW(attributes: *const c_void, name: *const u16) -> *mut c_void;
        fn SetInformationJobObject(job: *mut c_void, class: i32, info: *const c_void, size: u32) -> i32;
        fn AssignProcessToJobObject(job: *mut c_void, process: *mut c_void) -> i32;
        fn GetCurrentProcess() -> *mut c_void;
    }

    pub fn hold() {
        let limits = Limits { flags: KILL_ON_CLOSE, ..Default::default() };
        // SAFETY: con trỏ tới cấu trúc trên ngăn xếp, đúng cỡ. Tay nắm cố ý không đóng: nó đóng khi tiến trình dừng.
        unsafe {
            let job = CreateJobObjectW(null(), null());
            if job != null_mut() && SetInformationJobObject(job, EXTENDED, (&raw const limits).cast(), size_of::<Limits>() as u32) != 0 {
                AssignProcessToJobObject(job, GetCurrentProcess());
            }
        }
    }
}

/// Thêm hay bỏ đúng một thư mục trong Path của tài khoản. Không đụng mục khác, không đụng Path của máy.
mod path {
    /// Danh sách sau khi đổi, hoặc None khi không phải đổi gì.
    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn changed(list: &str, folder: &str, add: bool) -> Option<String> {
        let same = |p: &str| p.trim().trim_matches('"').trim_end_matches('\\').to_lowercase() == folder.to_lowercase();
        let there = list.split(';').any(same);
        match (add, there) {
            (true, true) | (false, false) => None,
            (true, false) if list.is_empty() => Some(folder.into()),
            (true, false) => Some(format!("{}{}{folder}", list, if list.ends_with(';') { "" } else { ";" })),
            (false, true) => Some(list.split(';').filter(|p| !same(p)).collect::<Vec<_>>().join(";")),
        }
    }

    #[cfg(not(windows))]
    pub fn run(folder: &std::path::Path, _: &str) -> Result<String, String> {
        Err(format!("only Windows has a per-user Path in the registry. Add this folder yourself: {}", folder.display()))
    }

    #[cfg(windows)]
    pub fn run(folder: &std::path::Path, what: &str) -> Result<String, String> {
        let folder = folder.to_str().ok_or("the folder name is not valid Unicode")?;
        if folder.contains(';') {
            return Err("the folder name has a semicolon, which Path cannot hold".into());
        }
        let key = registry::Key::open()?;
        let (kind, list) = key.path()?;
        let there = changed(&list, folder, true).is_none();
        if what == "status" {
            return Ok(if there { "on" } else { "off" }.into());
        }
        match changed(&list, folder, what == "add") {
            None => Ok(if there { "on, unchanged" } else { "off, unchanged" }.into()),
            Some(new) => {
                key.write(kind, &new)?;
                registry::tell();
                Ok(if what == "add" { "on" } else { "off" }.into())
            }
        }
    }

    #[cfg(windows)]
    mod registry {
        use std::ffi::c_void;
        use std::ptr::null_mut;

        const CURRENT_USER: *mut c_void = 0x8000_0001_u32 as i32 as isize as *mut c_void;
        const READ_WRITE: u32 = 0x0001 | 0x0002;
        const MISSING: i32 = 2;
        pub const PLAIN: u32 = 1;
        pub const EXPAND: u32 = 2;

        #[link(name = "advapi32")]
        extern "system" {
            fn RegOpenKeyExW(key: *mut c_void, name: *const u16, options: u32, access: u32, out: *mut *mut c_void) -> i32;
            fn RegQueryValueExW(key: *mut c_void, name: *const u16, reserved: *mut u32, kind: *mut u32, data: *mut u8, size: *mut u32) -> i32;
            fn RegSetValueExW(key: *mut c_void, name: *const u16, reserved: u32, kind: u32, data: *const u8, size: u32) -> i32;
            fn RegDeleteValueW(key: *mut c_void, name: *const u16) -> i32;
            fn RegCloseKey(key: *mut c_void) -> i32;
        }
        #[link(name = "user32")]
        extern "system" {
            fn SendMessageTimeoutW(window: *mut c_void, message: u32, w: usize, l: *const u16, flags: u32, ms: u32, result: *mut usize) -> isize;
        }

        fn wide(text: &str) -> Vec<u16> {
            text.encode_utf16().chain([0]).collect()
        }

        pub struct Key(*mut c_void);
        impl Drop for Key {
            fn drop(&mut self) {
                // SAFETY: tay nắm do RegOpenKeyExW trả về, chỉ đóng một lần.
                unsafe { RegCloseKey(self.0) };
            }
        }
        impl Key {
            pub fn open() -> Result<Self, String> {
                let mut key = null_mut();
                // SAFETY: chuỗi có số 0 cuối, con trỏ ra hợp lệ.
                match unsafe { RegOpenKeyExW(CURRENT_USER, wide("Environment").as_ptr(), 0, READ_WRITE, &mut key) } {
                    0 => Ok(Self(key)),
                    e => Err(format!("cannot open HKCU\\Environment, Windows error {e}")),
                }
            }

            pub fn path(&self) -> Result<(u32, String), String> {
                let name = wide("Path");
                let (mut kind, mut size) = (0, 0);
                // SAFETY: hỏi cỡ trước, rồi đọc vào bộ đệm đúng cỡ đó.
                unsafe {
                    match RegQueryValueExW(self.0, name.as_ptr(), null_mut(), &mut kind, null_mut(), &mut size) {
                        0 => {}
                        MISSING => return Ok((EXPAND, String::new())),
                        e => return Err(format!("cannot read the user Path, Windows error {e}")),
                    }
                    if kind != PLAIN && kind != EXPAND {
                        return Err(format!("the user Path has an unexpected registry type {kind}; left alone"));
                    }
                    let mut data = vec![0_u16; (size as usize).div_ceil(2) + 1];
                    let mut room = (data.len() * 2) as u32;
                    match RegQueryValueExW(self.0, name.as_ptr(), null_mut(), &mut kind, data.as_mut_ptr().cast(), &mut room) {
                        0 => {}
                        e => return Err(format!("cannot read the user Path, Windows error {e}")),
                    }
                    let end = data.iter().position(|c| *c == 0).unwrap_or(data.len());
                    // Có ký tự hỏng thì thà dừng còn hơn ghi lại một Path đã mất chữ.
                    String::from_utf16(&data[..end]).map(|t| (kind, t)).map_err(|_| "the user Path is not valid Unicode; left alone".into())
                }
            }

            pub fn write(&self, kind: u32, text: &str) -> Result<(), String> {
                // Chỉ còn mỗi mục của Studio thì trả lại như khi chưa có Path nào, không để một giá trị rỗng.
                if text.is_empty() {
                    // SAFETY: tên có số 0 cuối, khóa đang mở với quyền ghi.
                    return match unsafe { RegDeleteValueW(self.0, wide("Path").as_ptr()) } {
                        0 | MISSING => Ok(()),
                        e => Err(format!("cannot remove the user Path, Windows error {e}")),
                    };
                }
                let data = wide(text);
                // SAFETY: bộ đệm sống tới hết lời gọi, cỡ tính bằng byte kể cả số 0 cuối.
                match unsafe { RegSetValueExW(self.0, wide("Path").as_ptr(), 0, kind, data.as_ptr().cast(), (data.len() * 2) as u32) } {
                    0 => Ok(()),
                    e => Err(format!("cannot write the user Path, Windows error {e}")),
                }
            }
        }

        /// Báo Explorer đọc lại biến môi trường. Chương trình đang mở vẫn phải mở lại.
        pub fn tell() {
            let mut out = 0;
            // SAFETY: HWND_BROADCAST, WM_SETTINGCHANGE, chờ tối đa một giây cho mỗi cửa sổ.
            unsafe { SendMessageTimeoutW(0xffff as *mut c_void, 0x001a, 0, wide("Environment").as_ptr(), 0x0002, 1000, &mut out) };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{good, path::changed};

    #[test]
    fn names() {
        assert!(good("0.1.0-b303d156-de5f00f5-1a2b3c4d"));
        for bad in ["", "..", ".x", "a/b", "a\\b", "a b", "c:", &"x".repeat(121)] {
            assert!(!good(bad), "{bad}");
        }
    }

    #[test]
    fn user_path() {
        let me = r"C:\Users\Sơn\AppData\Local\HardwareStudioAI\bin";
        assert_eq!(changed("", me, true).as_deref(), Some(me));
        assert_eq!(changed(r"%USERPROFILE%\x;", me, true).unwrap(), format!(r"%USERPROFILE%\x;{me}"));
        let both = format!(r"C:\a;{me};C:\b");
        assert_eq!(changed(&both, me, true), None);
        assert_eq!(changed(&both.to_uppercase(), me, true), None);
        assert_eq!(changed(&both, me, false).unwrap(), r"C:\a;C:\b");
        assert_eq!(changed(r"C:\a;;C:\b", me, false), None);
        // Mục gần giống không phải của mình.
        assert_eq!(changed(&format!(r"{me}2;C:\b"), me, false), None);
        // Path dài vẫn còn nguyên từng mục.
        let long = (0..2000).map(|i| format!(r"C:\muc-{i}")).collect::<Vec<_>>().join(";");
        let with = changed(&long, me, true).unwrap();
        assert_eq!(changed(&with, me, false).unwrap(), long);
    }
}
