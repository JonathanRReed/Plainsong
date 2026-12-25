import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AppUpdater, Provider, type UpdateInfo } from "electron-updater";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  allowUpdaterDowngrade,
  isMonotonicUpdateCandidate,
  resolveUpdaterChannel,
} from "../../electron/updater-channel";

// electron-updater decides with its own semver whether a feed offers an update.
// package.json overrides that semver, so this runs electron-updater's real check
// against a feed held in memory.
class MemoryUpdater extends AppUpdater {
  constructor(version: string) {
    super(null, {
      version, name: "Plainsong", isPackaged: true, appUpdateConfigPath: "",
      userDataPath: userData, baseCachePath: userData,
      whenReady: () => Promise.resolve(), relaunch() {}, quit() {}, onQuit() {},
    });
  }
  protected doDownloadUpdate(): Promise<never> {
    throw new Error("the version check must not download");
  }
  quitAndInstall(): void {
    throw new Error("the version check must not install");
  }
}

let userData: string;
beforeAll(() => {
  userData = fs.mkdtempSync(path.join(os.tmpdir(), "plainsong-version-check-"));
});
afterAll(() => fs.rmSync(userData, { recursive: true, force: true }));

async function offersUpdate(running: string, offered: string): Promise<boolean | undefined> {
  class MemoryFeed extends Provider<UpdateInfo> {
    constructor() {
      super({ isUseMultipleRangeRequest: false, platform: "darwin", executor: null as never });
    }
    getLatestVersion(): Promise<UpdateInfo> {
      return Promise.resolve({
        version: offered, files: [], path: "", sha512: "", releaseDate: "2026-12-25",
      });
    }
    resolveFiles() {
      return [];
    }
  }
  const updater = new MemoryUpdater(running);
  updater.logger = null;
  updater.autoDownload = false;
  // The order the app uses: setting the channel also allows downgrades.
  updater.channel = resolveUpdaterChannel("beta");
  updater.allowPrerelease = true;
  updater.allowDowngrade = allowUpdaterDowngrade("beta");
  updater.setFeedURL({ provider: "custom", updateProvider: MemoryFeed });
  return (await updater.checkForUpdates())?.isUpdateAvailable;
}

describe("electron-updater version check", () => {
  it.each([
    ["an older beta", "0.9.0-beta.8", "0.9.0-beta.7", false],
    ["an older stable", "0.9.0-beta.8", "0.8.9", false],
    ["an alpha of the same version", "0.9.0-beta.8", "0.9.0-alpha.9", false],
    ["the same beta", "0.9.0-beta.8", "0.9.0-beta.8", false],
    ["the next beta", "0.9.0-beta.8", "0.9.0-beta.9", true],
    ["beta 10 after beta 9", "0.9.0-beta.9", "0.9.0-beta.10", true],
    ["beta 9 after beta 10", "0.9.0-beta.10", "0.9.0-beta.9", false],
    ["the stable release of a beta", "0.9.0-beta.8", "0.9.0", true],
    ["a beta of the running stable", "0.9.0", "0.9.0-beta.8", false],
    ["the same stable", "0.9.0", "0.9.0", false],
    ["a newer patch", "0.9.0", "0.9.1", true],
    ["minor 10 after minor 9", "0.9.0", "0.10.0", true],
  ])("%s: %s -> %s", async (_name, running, offered, expected) => {
    expect(await offersUpdate(running, offered)).toBe(expected);
    // The app checks the offer again with its own rule. Both have to agree.
    expect(isMonotonicUpdateCandidate(running, offered)).toBe(expected);
  });

  it("refuses a feed version that is not a version", async () => {
    await expect(offersUpdate("0.9.0", "newest")).rejects.toThrow(/valid semver version/);
  });
});
