//! Opening a finished file in the user's default app.
//!
//! This file stands alone on purpose. It uses `std` and, on Windows,
//! `windows-sys` and `dunce`, and nothing else from the crate, so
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

    // `canonicalize` returns the verbatim form (`\\?\C:\...`), which the
    // shell's path parser does not accept. `dunce` drops the prefix only when
    // the plain form names the same file. It keeps it for a long path, a UNC
    // path or a reserved device name, and the shell then refuses those, which
    // is an error and not a wrong file. `dunce` does not know that Win32 also
    // reserves `COM¹`, `LPT²` and their siblings, so a path holding a
    // superscript digit keeps its prefix as well.
    let has_superscript_digit = path.to_string_lossy().contains(['¹', '²', '³']);
    let display = if has_superscript_digit {
        path.to_path_buf()
    } else {
        dunce::simplified(path).to_path_buf()
    };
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
