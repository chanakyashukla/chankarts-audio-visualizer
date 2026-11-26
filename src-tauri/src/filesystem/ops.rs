use base64::Engine;
use serde::Serialize;
use std::path::Path;

use crate::state::AppPaths;

pub const MAX_B64_FILE_BYTES: u64 = 512 * 1024 * 1024; // 512 MB safety cap

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirEntryInfo {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub modified_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileInfo {
    pub path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub modified_ms: u64,
}

fn err(context: &str, e: std::io::Error) -> String {
    format!("{context}: {e}")
}

/// Atomic text write: temp file + replace, so an interrupted save can never
/// leave a half-written project behind.
pub fn write_text_file(path: &str, contents: &str) -> Result<(), String> {
    let target = Path::new(path);
    let parent = target
        .parent()
        .ok_or_else(|| format!("invalid path: {path}"))?;
    std::fs::create_dir_all(parent).map_err(|e| err("cannot create directory", e))?;
    let tmp = parent.join(format!(
        ".{}.tmp",
        target
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "file".to_string())
    ));
    std::fs::write(&tmp, contents).map_err(|e| err("cannot write file", e))?;
    if target.exists() {
        std::fs::remove_file(target).map_err(|e| err("cannot replace file", e))?;
    }
    std::fs::rename(&tmp, target).map_err(|e| err("cannot finalize file", e))?;
    Ok(())
}

pub fn read_text_file(path: &str) -> Result<String, String> {
    std::fs::read_to_string(path).map_err(|e| err("cannot read file", e))
}

pub fn read_file_b64(path: &str) -> Result<String, String> {
    let meta = std::fs::metadata(path).map_err(|e| err("cannot stat file", e))?;
    if meta.len() > MAX_B64_FILE_BYTES {
        return Err(format!(
            "file exceeds {} MB safety cap: {path}",
            MAX_B64_FILE_BYTES / (1024 * 1024)
        ));
    }
    let bytes = std::fs::read(path).map_err(|e| err("cannot read file", e))?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

pub fn write_file_b64(path: &str, data: &str) -> Result<(), String> {
    let target = Path::new(path);
    let parent = target
        .parent()
        .ok_or_else(|| format!("invalid path: {path}"))?;
    std::fs::create_dir_all(parent).map_err(|e| err("cannot create directory", e))?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(|e| format!("invalid base64 data: {e}"))?;
    std::fs::write(target, bytes).map_err(|e| err("cannot write file", e))
}

fn modified_ms(meta: &std::fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn list_dir(path: &str) -> Result<Vec<DirEntryInfo>, String> {
    let mut out = Vec::new();
    let entries = std::fs::read_dir(path).map_err(|e| err("cannot read directory", e))?;
    for entry in entries.flatten() {
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        out.push(DirEntryInfo {
            name: entry.file_name().to_string_lossy().into_owned(),
            path: entry.path().to_string_lossy().into_owned(),
            is_dir: meta.is_dir(),
            size_bytes: if meta.is_dir() { 0 } else { meta.len() },
            modified_ms: modified_ms(&meta),
        });
    }
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(out)
}

pub fn create_dir_all(path: &str) -> Result<(), String> {
    std::fs::create_dir_all(path).map_err(|e| err("cannot create directory", e))
}

pub fn copy_file(from: &str, to: &str) -> Result<(), String> {
    let target = Path::new(to);
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|e| err("cannot create directory", e))?;
    }
    std::fs::copy(from, to).map_err(|e| err("cannot copy file", e))?;
    Ok(())
}

pub fn delete_path(path: &str) -> Result<(), String> {
    let p = Path::new(path);
    if !p.exists() {
        return Ok(());
    }
    if p.is_dir() {
        std::fs::remove_dir_all(p).map_err(|e| err("cannot remove directory", e))
    } else {
        std::fs::remove_file(p).map_err(|e| err("cannot remove file", e))
    }
}

pub fn file_exists(path: &str) -> bool {
    Path::new(path).exists()
}

pub fn stat_file(path: &str) -> Result<FileInfo, String> {
    let meta = std::fs::metadata(path).map_err(|e| err("cannot stat file", e))?;
    Ok(FileInfo {
        path: path.to_string(),
        is_dir: meta.is_dir(),
        size_bytes: if meta.is_dir() { 0 } else { meta.len() },
        modified_ms: modified_ms(&meta),
    })
}

/// Append a timestamped line to Logs/app.log (rotated once at 5 MB).
pub fn append_log(paths: &AppPaths, message: &str) {
    use std::io::Write;
    let log_path = Path::new(&paths.logs).join("app.log");
    if let Ok(meta) = std::fs::metadata(&log_path) {
        if meta.len() > 5 * 1024 * 1024 {
            let rotated = Path::new(&paths.logs).join("app.log.1");
            let _ = std::fs::rename(&log_path, rotated);
        }
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&log_path) {
        let ts = chrono_like_timestamp();
        let _ = writeln!(f, "[{ts}] {message}");
    }
}

/// Local ISO-8601-ish timestamp without pulling in a date crate.
fn chrono_like_timestamp() -> String {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64;
    let (y, mo, d, h, mi, s) = civil_from_unix(now);
    format!("{y:04}-{mo:02}-{d:02}T{h:02}:{mi:02}:{s:02}Z")
}

/// Howard Hinnant's civil-from-days algorithm (UTC).
fn civil_from_unix(secs: i64) -> (i64, u32, u32, u32, u32, u32) {
    let days = secs.div_euclid(86400);
    let rem = secs.rem_euclid(86400);
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = if m <= 2 { y + 1 } else { y };
    (
        y,
        m,
        d,
        (rem / 3600) as u32,
        ((rem % 3600) / 60) as u32,
        (rem % 60) as u32,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_write_read_round_trip_is_atomic() {
        let dir = std::env::temp_dir().join("cav-ops-test");
        let _ = std::fs::remove_dir_all(&dir);
        let path = dir.join("x.json").to_string_lossy().into_owned();
        write_text_file(&path, "hello").unwrap();
        write_text_file(&path, "world").unwrap();
        assert_eq!(read_text_file(&path).unwrap(), "world");
        // temp file must not linger
        assert!(!dir.join(".x.json.tmp").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn b64_round_trip() {
        let dir = std::env::temp_dir().join("cav-ops-b64");
        let _ = std::fs::remove_dir_all(&dir);
        let path = dir.join("blob.bin").to_string_lossy().into_owned();
        write_file_b64(&path, "aGVsbG8=").unwrap();
        assert_eq!(read_file_b64(&path).unwrap(), "aGVsbG8=");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn timestamp_is_plausible() {
        let (y, mo, d, ..) = civil_from_unix(1_700_000_000); // 2023-11-14
        assert_eq!((y, mo, d), (2023, 11, 14));
    }
}
