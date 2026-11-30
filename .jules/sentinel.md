## 2025-05-10 - Cloud Location Path Validation Edge Cases
**Vulnerability:** `parseCloudLocationRequest` validated relative paths against leading slashes and `..` segments, but missed null byte injection (`\0`) and Windows drive-relative paths (e.g. `C:Folder`).
**Learning:** Checking only leading slashes and path split parts leaves null bytes and Windows drive-qualified relative paths unvalidated.
**Prevention:** Explicitly reject `\0` and `/^[A-Za-z]:/` when enforcing relative path constraints for file system or cloud storage operations in Electron IPC handlers.

## 2026-11-30 - Windows opener, padded dot segments, and trailing DNS dots (resolved in #234)
**Vulnerability:** `open_path_in_default_app` ran `cmd /C start "" <path>` on Windows, so a file name holding `&` ran a second command. The cloud folder validators refused exact `.` and `..` segments but accepted `.. ` and `. .`.
**Learning:** These were reported daily for two months because no report was merged, so each run found the same code again. Both are fixed: the opener calls `ShellExecuteExW` (`rust-sidecar/src/default_app_opener.rs`, checked on Windows by `rust-sidecar/default-app-opener-check`), and all three folder validators refuse segments made only of dots and whitespace.
**Prevention:** Do not reopen these. Hostnames with exactly one trailing dot are normalized (#161). Hostnames with two or more trailing dots are refused on purpose: they fail closed in every allowlist, tests pin that, and stripping them would widen the allowlists for a host nothing resolves. Do not propose normalizing them.
