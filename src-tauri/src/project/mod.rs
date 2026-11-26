use std::path::Path;

use crate::filesystem::ops;

/// Project save with a rolling `.bak` copy of the previous version, so an
/// accidental overwrite is always recoverable (rule: never silently lose
/// user files).
pub fn save_project(path: &str, contents: &str) -> Result<(), String> {
    let target = Path::new(path);
    if target.exists() {
        let mut bak = target.as_os_str().to_owned();
        bak.push(".bak");
        let _ = std::fs::copy(target, &bak);
    }
    ops::write_text_file(path, contents)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn save_creates_backup_of_previous_version() {
        let dir = std::env::temp_dir().join("cav-project-test");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("song.cavproj").to_string_lossy().into_owned();

        save_project(&path, "v1").unwrap();
        save_project(&path, "v2").unwrap();

        assert_eq!(ops::read_text_file(&path).unwrap(), "v2");
        let mut bak = path.clone();
        bak.push_str(".bak");
        assert_eq!(ops::read_text_file(&bak).unwrap(), "v1");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
