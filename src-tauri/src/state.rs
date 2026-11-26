use serde::Serialize;
use std::path::{Path, PathBuf};

/// Resolved application directories. In portable mode every directory lives
/// beside the application on the removable drive; otherwise a per-user
/// operating-system location is used. See PORTABILITY.md.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPaths {
    pub root: String,
    pub portable: bool,
    pub data: String,
    pub projects: String,
    pub presets: String,
    pub media_cache: String,
    pub export_cache: String,
    pub logs: String,
}

pub struct AppState {
    pub paths: AppPaths,
}

const FOLDERS: [&str; 6] = ["Data", "Projects", "Presets", "MediaCache", "ExportCache", "Logs"];

fn dir_writable(dir: &Path) -> bool {
    let probe = dir.join(".chankarts-write-test");
    match std::fs::write(&probe, b"ok") {
        Ok(_) => {
            let _ = std::fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

fn looks_like_portable_root(dir: &Path) -> bool {
    dir.join("Data").is_dir() && dir.join("Projects").is_dir() && dir.join("Presets").is_dir()
}

fn make_paths(root: &Path, portable: bool) -> AppPaths {
    let data = root.join("Data");
    let projects = root.join("Projects");
    let presets = root.join("Presets");
    let media_cache = root.join("MediaCache");
    let export_cache = root.join("ExportCache");
    let logs = root.join("Logs");
    for name in FOLDERS {
        let _ = std::fs::create_dir_all(root.join(name));
    }
    AppPaths {
        root: root.to_string_lossy().into_owned(),
        portable,
        data: data.to_string_lossy().into_owned(),
        projects: projects.to_string_lossy().into_owned(),
        presets: presets.to_string_lossy().into_owned(),
        media_cache: media_cache.to_string_lossy().into_owned(),
        export_cache: export_cache.to_string_lossy().into_owned(),
        logs: logs.to_string_lossy().into_owned(),
    }
}

fn fallback_root() -> PathBuf {
    if cfg!(target_os = "windows") {
        let appdata = std::env::var("APPDATA").unwrap_or_else(|_| ".".to_string());
        PathBuf::from(appdata).join("ChankArts Audio Visualizer")
    } else {
        let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
        PathBuf::from(home).join("Library").join("Application Support").join("ChankArts Audio Visualizer")
    }
}

/// Detect the portable installation root by walking up from the executable
/// directory looking for the sibling Data/Projects/Presets layout. If the
/// drive is read-only or the layout is absent, fall back to the OS location.
pub fn resolve_paths() -> AppPaths {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            let mut dir = exe_dir.to_path_buf();
            // Deep paths (app bundles in build trees) need plenty of levels.
            for _ in 0..16 {
                if looks_like_portable_root(&dir) && dir_writable(&dir) {
                    return make_paths(&dir, true);
                }
                match dir.parent() {
                    Some(parent) => dir = parent.to_path_buf(),
                    None => break,
                }
            }
        }
    }
    let root = fallback_root();
    make_paths(&root, false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_portable_root_layout() {
        let tmp = std::env::temp_dir().join("cav-paths-test");
        let _ = std::fs::remove_dir_all(&tmp);
        for name in ["Data", "Projects", "Presets"] {
            std::fs::create_dir_all(tmp.join(name)).unwrap();
        }
        assert!(looks_like_portable_root(&tmp));
        assert!(!looks_like_portable_root(&tmp.join("nope")));
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn fallback_root_contains_product_name() {
        let root = fallback_root();
        assert!(root.to_string_lossy().contains("ChankArts Audio Visualizer"));
    }
}
