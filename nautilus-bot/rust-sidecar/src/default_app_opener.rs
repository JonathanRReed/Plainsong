//! Opening a finished file in the user's default app.
//!
//! This file stands alone on purpose. It uses `std` and, on Windows,
//! `windows-sys`, and nothing else from the crate, so
//! `default-app-opener-check/` can compile and run it on a Windows runner
//! without building the whole sidecar. Keep it that way.
//!
//! No platform here goes through a shell. The path is always one argument (or,
//! on Windows, one field of a struct), never text that something re-parses.

use std::path::Path;

pub(crate) fn open_path_in_default_app(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        open_with_shell_execute(path)
    }

    #[cfg(not(target_os = "windows"))]
    {
        // (program, the name the error message has always used)
        #[cfg(target_os = "macos")]
        const OPENER: (&str, &str) = ("/usr/bin/open", "open");
        #[cfg(not(target_os = "macos"))]
        const OPENER: (&str, &str) = ("xdg-open", "xdg-open");

        let status = std::process::Command::new(OPENER.0)
            .arg(path)
            .status()
            .map_err(|e| {
                format!(
                    "Failed to launch '{}' for '{}': {}",
                    OPENER.1,
                    path.display(),
                    e
                )
            })?;
        if !status.success() {
            return Err(format!(
                "Default app open command failed for '{}'",
                path.display()
            ));
        }
        Ok(())
    }
}

/// Ask the Windows shell to open `path`, with no command line in between.
///
/// This used to run `cmd /C start "" <path>`. `cmd.exe` parses its own command
/// line, and a file name may legally hold `&`, `,`, `^` and `%`. Rust only
/// quotes an argument that contains a space, so a file called
/// `notes&md,pwned&x.txt` reached `cmd` bare and ran `md pwned` as a second
/// command. `ShellExecuteExW` takes the path as a wide string in a struct
/// field. Nothing splits it, expands it or looks for an operator in it.
///
/// The call runs on its own short-lived thread because the shell wants a COM
/// single-threaded apartment, and the caller's thread may already belong to a
/// different one. `SEE_MASK_NOASYNC` makes the call finish before that thread
/// exits; `SEE_MASK_FLAG_NO_UI` keeps a failure from raising a dialog nobody
/// is there to dismiss, so it comes back as an error instead.
#[cfg(target_os = "windows")]
fn open_with_shell_execute(path: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::System::Com::{
        CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE,
    };
    use windows_sys::Win32::UI::Shell::{
        ShellExecuteExW, SEE_MASK_FLAG_NO_UI, SEE_MASK_NOASYNC, SHELLEXECUTEINFOW,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    // `canonicalize` returns the verbatim form (`\\?\C:\...`), and the shell's
    // path parser cannot be relied on to take it.
    let display = shell_path(path);
    let file: Vec<u16> = display
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    if file[..file.len() - 1].contains(&0) {
        return Err(format!(
            "Refusing to open '{}': the path contains a NUL",
            display.display()
        ));
    }

    let outcome = std::thread::spawn(move || {
        // SAFETY: plain FFI. `file` is a NUL-terminated UTF-16 buffer owned by
        // this closure, so it outlives the call. `info` is a C struct for
        // which all-zero is a valid value, and every field the API reads is
        // either set below or documented as optional when zero. COM is
        // initialized and released on this thread only.
        unsafe {
            let com = CoInitializeEx(
                std::ptr::null(),
                (COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE) as u32,
            );
            if com < 0 {
                return Err(std::io::Error::from_raw_os_error(com));
            }
            let mut info: SHELLEXECUTEINFOW = std::mem::zeroed();
            info.cbSize = std::mem::size_of::<SHELLEXECUTEINFOW>() as u32;
            info.fMask = SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI;
            // `lpVerb` stays null, which asks for the file type's default
            // action: what a double-click does, and what `start` did. Naming
            // "open" fails for a type that registers only "play" or "edit".
            info.lpFile = file.as_ptr();
            info.nShow = SW_SHOWNORMAL;
            let result = if ShellExecuteExW(&mut info) != 0 {
                Ok(())
            } else {
                Err(std::io::Error::last_os_error())
            };
            CoUninitialize();
            result
        }
    })
    .join()
    .map_err(|_| "The Windows opener thread panicked".to_string())?;

    outcome.map_err(|e| {
        format!(
            "Windows could not open '{}' in its default app: {}",
            display.display(),
            e
        )
    })
}

/// `path` without its verbatim prefix, when the plain form names the same
/// file. Otherwise `path` unchanged: the shell may refuse it, which is an
/// error, but it can never open a different file.
///
/// The prefix switches off Win32 path normalization, so dropping it is only
/// safe when normalization would change nothing. That rules out a UNC share, a
/// path of 260 characters or more, and any name `plain_name_means_the_same`
/// turns down.
#[cfg(target_os = "windows")]
fn shell_path(path: &Path) -> std::path::PathBuf {
    use std::path::{Component, PathBuf, Prefix};

    let unchanged = || path.to_path_buf();
    // The plain form is the input's own text after `\\?\`, never something
    // rebuilt from its parts, so nothing `components` smooths over (a doubled
    // or trailing separator) can slip into it.
    let Some(plain) = path.to_str().and_then(|text| text.strip_prefix(r"\\?\")) else {
        return unchanged();
    };
    if plain.ends_with('\\') || plain.contains(r"\\") || plain.encode_utf16().count() >= 260 {
        return unchanged();
    }

    let mut components = path.components();
    let Some(Component::Prefix(prefix)) = components.next() else {
        return unchanged();
    };
    if !matches!(prefix.kind(), Prefix::VerbatimDisk(_)) {
        return unchanged();
    }
    // `\\?\C:` with nothing after it is the volume itself, which is not the
    // directory `C:\`. Only a rooted path with at least one name converts.
    if components.next() != Some(Component::RootDir) {
        return unchanged();
    }
    let mut names = 0;
    for component in components {
        match component {
            Component::Normal(name) if name.to_str().is_some_and(plain_name_means_the_same) => {
                names += 1;
            }
            _ => return unchanged(),
        }
    }
    if names == 0 {
        return unchanged();
    }
    PathBuf::from(plain)
}

/// Whether Win32 reads `name` as written once the verbatim prefix is gone.
///
/// It does not when the name ends in a dot or a space (both are dropped), or
/// when the part before the first dot is a device: `NUL.notes.txt` is `NUL`,
/// and `COM¹` counts as a COM port just as `COM1` does.
#[cfg(target_os = "windows")]
fn plain_name_means_the_same(name: &str) -> bool {
    if name.is_empty() || name.ends_with([' ', '.']) {
        return false;
    }
    if name.chars().any(|c| {
        c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
    }) {
        return false;
    }
    let stem = name
        .split('.')
        .next()
        .unwrap_or(name)
        .trim_end_matches(' ')
        .to_uppercase();
    if matches!(
        stem.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) {
        return false;
    }
    let mut rest = stem.chars();
    let port: String = rest.by_ref().take(3).collect();
    if port == "COM" || port == "LPT" {
        if let (Some(number), None) = (rest.next(), rest.next()) {
            if number.is_ascii_digit() || matches!(number, '¹' | '²' | '³') {
                return false;
            }
        }
    }
    true
}

#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::shell_path;
    use std::path::{Path, PathBuf};

    #[test]
    fn drops_the_verbatim_prefix_when_the_plain_path_is_the_same_file() {
        for (verbatim, plain) in [
            (
                r"\\?\C:\Users\me\Documents\Plainsong\notes&md,pwned&x.txt",
                r"C:\Users\me\Documents\Plainsong\notes&md,pwned&x.txt",
            ),
            (
                r"\\?\D:\Plainsong\Room 10m².txt",
                r"D:\Plainsong\Room 10m².txt",
            ),
            (r"\\?\C:\Plainsong\console.txt", r"C:\Plainsong\console.txt"),
            (r"\\?\C:\Plainsong\COM1x.txt", r"C:\Plainsong\COM1x.txt"),
            (
                r"\\?\C:\Plainsong\.hidden\a.b.md",
                r"C:\Plainsong\.hidden\a.b.md",
            ),
        ] {
            assert_eq!(shell_path(Path::new(verbatim)), PathBuf::from(plain));
        }
        // A path that is already plain is left alone.
        let plain = Path::new(r"C:\Plainsong\notes.txt");
        assert_eq!(shell_path(plain), plain);
    }

    #[test]
    fn keeps_the_verbatim_prefix_when_the_plain_path_would_be_another_file() {
        let long = format!(r"\\?\C:\Plainsong\{}.txt", "a".repeat(250));
        for verbatim in [
            r"\\?\C:\Plainsong\NUL",
            r"\\?\C:\Plainsong\nul.txt",
            r"\\?\C:\Plainsong\NUL.notes.txt",
            r"\\?\C:\Plainsong\aux .txt",
            r"\\?\C:\Plainsong\COM1.txt",
            r"\\?\C:\Plainsong\COM0",
            r"\\?\C:\Plainsong\COM¹.txt",
            r"\\?\C:\Plainsong\lpt³\notes.md",
            r"\\?\C:\Plainsong\CONOUT$",
            r"\\?\C:\Plainsong\trailing.\notes.txt",
            r"\\?\C:\Plainsong\trailing \notes.txt",
            r"\\?\UNC\server\share\notes.txt",
            r"\\?\C:",
            r"\\?\C:\",
            r"\\?\C:\Plainsong\\notes.txt",
            r"\\?\C:\Plainsong\notes\",
            long.as_str(),
        ] {
            assert_eq!(
                shell_path(Path::new(verbatim)),
                PathBuf::from(verbatim),
                "{verbatim}"
            );
        }
    }
}
