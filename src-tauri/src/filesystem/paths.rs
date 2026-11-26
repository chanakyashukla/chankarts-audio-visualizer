use std::path::{Path, PathBuf};

/// OS-aware tiny path helpers used by commands and tests.

pub fn join(parts: &[String]) -> String {
    let mut p = PathBuf::new();
    for part in parts {
        p.push(part);
    }
    p.to_string_lossy().into_owned()
}

pub fn parent_of(path: &str) -> Option<String> {
    Path::new(path)
        .parent()
        .map(|p| p.to_string_lossy().into_owned())
}

pub fn file_name_of(path: &str) -> String {
    Path::new(path)
        .file_name()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// Deterministic, filesystem-safe cache key derived from a source path and
/// its size/mtime so re-importing the same file reuses the same cache entry.
pub fn cache_key(source_path: &str, size: u64, modified_ms: u64) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325; // FNV-1a
    for b in source_path
        .as_bytes()
        .iter()
        .chain(size.to_le_bytes().iter())
        .chain(modified_ms.to_le_bytes().iter())
    {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    format!("{hash:016x}")
}

pub fn sanitize_stem(name: &str) -> String {
    let stem = Path::new(name)
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "audio".to_string());
    let cleaned: String = stem
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' || c == ' ' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim().to_string();
    if trimmed.is_empty() {
        "audio".to_string()
    } else {
        trimmed.chars().take(64).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cache_key_is_deterministic_and_distinct() {
        let a = cache_key("/a/one.mp3", 10, 20);
        let b = cache_key("/a/one.mp3", 10, 20);
        let c = cache_key("/a/one.mp3", 11, 20);
        assert_eq!(a, b);
        assert_ne!(a, c);
    }

    #[test]
    fn sanitize_stem_removes_odd_characters() {
        assert_eq!(sanitize_stem("my song?.mp3"), "my song_");
        assert_eq!(sanitize_stem("///"), "audio");
    }
}
