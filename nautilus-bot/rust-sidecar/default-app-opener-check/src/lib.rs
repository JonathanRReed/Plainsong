//! Test harness for `../../src/default_app_opener.rs`. See Cargo.toml.
#![allow(dead_code)]

#[path = "../../src/default_app_opener.rs"]
mod default_app_opener;

#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::default_app_opener::open_path_in_default_app;
    use std::path::{Path, PathBuf};
    use std::time::{Duration, Instant};

    /// A file name that is legal on Windows and is three commands to
    /// `cmd.exe`: `&` separates them and `,` counts as a space, so the middle
    /// one is `md <marker>`. Returns the canonical (verbatim) directory and
    /// file, which is the form the sidecar passes in.
    fn hostile_file(marker: &str) -> (PathBuf, PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "plainsong-opener-{}-{}",
            marker,
            std::process::id()
        ));
        std::fs::create_dir_all(&dir).expect("create temp dir");
        let dir = dir.canonicalize().expect("canonicalize temp dir");
        let file = dir.join(format!("notes&md,{marker}&x.txt"));
        std::fs::write(&file, "Plainsong opener check\n").expect("write file");
        // Rust quotes an argument that holds a space, and inside quotes `&`
        // means nothing to cmd. The name only bites when the whole path is
        // free of spaces, so a temp directory with one would make these tests
        // pass for the wrong reason.
        assert!(
            !file.to_string_lossy().contains(char::is_whitespace),
            "the temp path must not contain whitespace: {}",
            file.display()
        );
        (dir, file)
    }

    fn marker_exists(dir: &Path, marker: &str) -> bool {
        // An injected `md` lands in the working directory of whatever ran it.
        dir.join(marker).exists()
            || std::env::current_dir()
                .map(|cwd| cwd.join(marker).exists())
                .unwrap_or(false)
    }

    /// The bug, reproduced with the command line this module used to build.
    #[test]
    fn baseline_cmd_start_runs_a_command_hidden_in_the_file_name() {
        let marker = "pwned_by_cmd";
        let (dir, file) = hostile_file(marker);
        // cmd cannot use a verbatim path as its working directory.
        let plain_dir = dunce::simplified(&dir).to_path_buf();
        let plain_file = dunce::simplified(&file).to_path_buf();
        // The first fragment is `start "" <dir>\notes`. Make it a real
        // directory so `start` opens a folder instead of raising a dialog.
        std::fs::create_dir_all(plain_dir.join("notes")).expect("create decoy dir");

        let mut child = std::process::Command::new("cmd")
            .args(["/C", "start", ""])
            .arg(&plain_file)
            .current_dir(&plain_dir)
            .spawn()
            .expect("run cmd");
        let deadline = Instant::now() + Duration::from_secs(30);
        while Instant::now() < deadline && !marker_exists(&dir, marker) {
            std::thread::sleep(Duration::from_millis(250));
        }
        let _ = child.kill();
        let _ = child.wait();
        assert!(
            marker_exists(&dir, marker),
            "expected `cmd /C start` to run the `md` hidden in {}",
            plain_file.display()
        );
    }

    #[test]
    fn opens_a_hostile_file_name_without_running_it() {
        let marker = "pwned_by_opener";
        let (dir, file) = hostile_file(marker);
        assert!(file.to_string_lossy().starts_with(r"\\?\"));
        open_path_in_default_app(&file).expect("the shell opens a .txt file");
        std::thread::sleep(Duration::from_secs(3));
        assert!(
            !marker_exists(&dir, marker),
            "the opener ran a command hidden in {}",
            file.display()
        );
    }

    #[test]
    fn reports_a_missing_file_as_an_error_instead_of_a_dialog() {
        let (dir, _) = hostile_file("missing");
        let error = open_path_in_default_app(&dir.join("not-there&md,pwned_missing&x.txt"))
            .expect_err("a missing file cannot be opened");
        assert!(error.contains("could not open"), "{error}");
        assert!(!marker_exists(&dir, "pwned_missing"));
    }
}
