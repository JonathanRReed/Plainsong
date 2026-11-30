export type CloudLocationRequest = {
  provider: "one_drive" | "google_drive" | "proton_drive" | "i_cloud";
  remoteName: string | null;
  folder: string;
};

const RCLONE_REMOTE_PATTERN = /^[A-Za-z0-9_-]{1,64}:?$/;

// "." and "..", and anything a file system may read as one of them. Win32
// drops trailing dots and spaces from a path segment, so ".. " and ". ." name
// the parent directory there. No backup folder worth keeping is made of only
// dots and spaces, so the whole shape is refused on every platform.
//
// `*` also refuses an empty segment ("a//b"), and U+0085 is spelled out
// because `\s` leaves it out. Both match the sidecar's `validate_cloud_folder`,
// which would otherwise refuse at sync time a folder this accepted.
const RELATIVE_SEGMENT_PATTERN = /^[\s\u0085.]*$/;

export function parseCloudLocationRequest(args: unknown): CloudLocationRequest {
  const payload = (args ?? {}) as Record<string, unknown>;
  const provider = payload.provider;
  if (
    provider !== "one_drive" &&
    provider !== "google_drive" &&
    provider !== "proton_drive" &&
    provider !== "i_cloud"
  ) {
    throw new Error("Choose a supported cloud provider");
  }

  const folder = typeof payload.folder === "string" ? payload.folder.trim() : "";
  if (
    !folder ||
    folder.length > 160 ||
    folder.includes("\0") ||
    folder.startsWith("/") ||
    folder.startsWith("\\") ||
    /^[A-Za-z]:/.test(folder) ||
    folder
      // The sidecar trims trailing slashes, so "Backups/" stays valid.
      .replace(/[\\/]+$/, "")
      .split(/[\\/]/)
      .some((part) => RELATIVE_SEGMENT_PATTERN.test(part))
  ) {
    throw new Error("Cloud folder must be a safe relative path");
  }

  if (provider === "i_cloud") {
    return { provider, remoteName: null, folder };
  }

  const remoteName =
    typeof payload.remoteName === "string" ? payload.remoteName.trim() : "";
  if (!RCLONE_REMOTE_PATTERN.test(remoteName)) {
    throw new Error("Enter a valid rclone remote name");
  }
  return {
    provider,
    remoteName: remoteName.replace(/:$/, ""),
    folder,
  };
}

export function cloudLocationConfirmationDetail(request: CloudLocationRequest): string {
  if (request.provider === "i_cloud") {
    return `Plainsong will write beta backups inside the folder you select, under ${request.folder}.`;
  }
  return `Plainsong will upload beta backups to ${request.remoteName}:${request.folder}.`;
}
