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
    // Tệp nào sắp chạy thì so với biên nhận trước: cập nhật dở dang hay ổ đĩa hỏng phải dừng ở đây, không chạy nửa chừng.
    // Người ghi được vào thư mục này cũng ghi được biên nhận, nên đây không thay cho chữ ký của bộ cài.
    if let Err(why) = receipt::check(&kit, name, &home.join("bin").join("bien-nhan.txt"), &[&node, &script]) {
        stop(3, &format!("the installed Hardware AI Studio does not match its receipt ({why}). Run its installer again; your drawings are kept. / Bản đã cài không khớp biên nhận. Chạy lại bộ cài, bản vẽ được giữ."));
    }
    let mut child = Command::new(&node);
    // Bản cài nào đặt tệp này thì mở đúng bản đó. NODE_OPTIONS có thể nạp mã khác vào Node, nên không chuyển.
    child.arg(&script).env("HARDWARE_STUDIO_HOME", &home).env_remove("NODE_OPTIONS").env_remove("NODE_PATH");
    if let Some(name) = route {
        child.args(["--from", name]);
    }
    exit(hand_over(child));
}

/// Biên nhận do bộ cài ghi: dòng đầu là tên bộ công cụ, mỗi dòng sau là SHA-256 và tên tệp trong bộ đó.
mod receipt {
    use super::good;
    use std::fs::{self, File};
    use std::io::Read;
    use std::path::{Path, PathBuf};

    /// Lời lỗi chỉ nêu tên tệp bên trong bộ công cụ, không nêu thư mục của tài khoản.
    pub fn check(kit: &Path, name: &str, list: &Path, needed: &[&PathBuf]) -> Result<(), String> {
        let text = fs::read_to_string(list).map_err(|_| "no receipt")?;
        let mut lines = text.lines();
        if lines.next() != Some(name) {
            return Err("the receipt is for another version".into());
        }
        let mut seen = Vec::new();
        for line in lines {
            let (sum, inner) = line.split_once("  ").filter(|(s, _)| s.len() == 64).ok_or("the receipt is damaged")?;
            if !inner.split('/').all(good) {
                return Err("the receipt is damaged".into());
            }
            let file = inner.split('/').fold(kit.to_path_buf(), |at, part| at.join(part));
            match sha256(&file) {
                Ok(found) if found == sum => seen.push(file),
                Ok(_) => return Err(format!("{inner} has changed")),
                Err(_) => return Err(format!("{inner} is missing")),
            }
        }
        if needed.iter().all(|n| seen.contains(n)) { Ok(()) } else { Err("the receipt is incomplete".into()) }
    }

    pub fn sha256(file: &Path) -> std::io::Result<String> {
        let mut from = File::open(file)?;
        let mut state = START;
        let mut data = vec![0_u8; 1 << 20];
        let (mut held, mut total) = (0, 0_u64);
        loop {
            let got = from.read(&mut data[held..])?;
            if got == 0 {
                break;
            }
            total += got as u64;
            held += got;
            let whole = held - held % 64;
            data[..whole].chunks_exact(64).for_each(|b| mix(&mut state, b));
            data.copy_within(whole..held, 0);
            held -= whole;
        }
        let mut last = data[..held].to_vec();
        last.push(0x80);
        while last.len() % 64 != 56 {
            last.push(0);
        }
        last.extend((total * 8).to_be_bytes());
        last.chunks_exact(64).for_each(|b| mix(&mut state, b));
        Ok(state.iter().map(|w| format!("{w:08x}")).collect())
    }

    // FIPS 180-4.
    const START: [u32; 8] = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    #[rustfmt::skip]
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];

    fn mix(state: &mut [u32; 8], block: &[u8]) {
        let mut w = [0_u32; 64];
        for (to, from) in w.iter_mut().zip(block.chunks_exact(4)) {
            *to = u32::from_be_bytes([from[0], from[1], from[2], from[3]]);
        }
        for i in 16..64 {
            let (a, b) = (w[i - 15], w[i - 2]);
            let low = a.rotate_right(7) ^ a.rotate_right(18) ^ (a >> 3);
            let high = b.rotate_right(17) ^ b.rotate_right(19) ^ (b >> 10);
            w[i] = w[i - 16].wrapping_add(low).wrapping_add(w[i - 7]).wrapping_add(high);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = *state;
        for i in 0..64 {
            let one = h.wrapping_add(e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25)).wrapping_add((e & f) ^ (!e & g)).wrapping_add(K[i]).wrapping_add(w[i]);
            let two = (a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22)).wrapping_add((a & b) ^ (a & c) ^ (b & c));
            (h, g, f, e, d, c, b, a) = (g, f, e, d.wrapping_add(one), c, b, a, one.wrapping_add(two));
        }
        for (to, from) in state.iter_mut().zip([a, b, c, d, e, f, g, h]) {
            *to = to.wrapping_add(from);
        }
    }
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
            // Windows hay để dấu ; ở cuối. Giữ nó sau mục của mình, để lúc gỡ Path trở lại đúng từng chữ.
            (true, false) if list.ends_with(';') => Some(format!("{list}{folder};")),
            (true, false) => Some(format!("{list};{folder}")),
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
    use super::{good, path::changed, receipt};
    use std::fs;

    #[test]
    fn names() {
        assert!(good("0.1.0-b303d156-de5f00f5-1a2b3c4d"));
        for bad in ["", "..", ".x", "a/b", "a\\b", "a b", "c:", &"x".repeat(121)] {
            assert!(!good(bad), "{bad}");
        }
    }

    #[test]
    fn hashes_and_receipts() {
        let kit = std::env::temp_dir().join(format!("studio-bien-nhan-{}", std::process::id()));
        fs::create_dir_all(kit.join("a")).unwrap();
        let (one, two, list) = (kit.join("node"), kit.join("a").join("b.mjs"), kit.join("bien-nhan.txt"));
        fs::write(&one, "abc").unwrap();
        // Dài hơn một lượt đọc và lẻ khối: một triệu chữ a và thêm một MiB.
        fs::write(&two, "a".repeat(1_000_000)).unwrap();
        let (abc, million) = ("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
        assert_eq!(receipt::sha256(&one).unwrap(), abc);
        assert_eq!(receipt::sha256(&two).unwrap(), million);
        fs::write(&two, "").unwrap();
        let empty = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
        assert_eq!(receipt::sha256(&two).unwrap(), empty);
        let see = |text: &str| {
            fs::write(&list, text).unwrap();
            receipt::check(&kit, "k1", &list, &[&one, &two])
        };
        let good = format!("k1\n{abc}  node\n{empty}  a/b.mjs\n");
        assert_eq!(see(&good), Ok(()));
        for (text, why) in [
            (good.replace("k1", "k2"), "the receipt is for another version"),
            (format!("k1\n{abc}  node\n"), "the receipt is incomplete"),
            (good.replace("ba78", "ba79"), "node has changed"),
            (good.replace("b.mjs", "c.mjs"), "a/c.mjs is missing"),
            (good.replace("a/b.mjs", "../b.mjs"), "the receipt is damaged"),
            (good.replace("  node", " node"), "the receipt is damaged"),
        ] {
            assert_eq!(see(&text), Err(why.into()));
        }
        fs::remove_file(&list).unwrap();
        assert_eq!(receipt::check(&kit, "k1", &list, &[]), Err("no receipt".into()));
        fs::remove_dir_all(&kit).unwrap();
    }

    #[test]
    fn user_path() {
        let me = r"C:\Users\Ân\AppData\Local\HardwareStudioAI\bin";
        assert_eq!(changed("", me, true).as_deref(), Some(me));
        for old in [r"%USERPROFILE%\x", r"%USERPROFILE%\x;", r"C:\a;;C:\b;", ";"] {
            let with = changed(old, me, true).unwrap();
            assert!(with.starts_with(old) && with.split(';').any(|p| p == me), "{with}");
            assert_eq!(changed(&with, me, false).unwrap(), old);
        }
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
