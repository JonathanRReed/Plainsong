import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = process.cwd();

function read(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), "utf8");
}

const HELPER_NAME = "plainsong-native-calendar-helper";
const CALENDAR_USAGE_DESCRIPTION =
  "Plainsong reads your calendar to help you prepare for and capture meetings, and, if enabled, spell names locally. It does not change your calendar. If you choose cloud AI, selected meeting details may be sent to that provider.";

describe("calendar helper entitlements", () => {
  it("grants calendars and contact names, and nothing else", () => {
    // The point of compiling a separate binary is that the app's own
    // signature — microphone, Apple Events, and the Accessibility grant it
    // holds at runtime — never has to carry calendar reading too.
    const entitlements = read("build-resources/entitlements.mac.calendar-helper.plist");
    const keys = [...entitlements.matchAll(/<key>([^<]+)<\/key>/g)].map(
      ([, key]) => key,
    );

    expect(keys).toEqual([
      "com.apple.security.personal-information.addressbook",
      "com.apple.security.personal-information.calendars",
    ]);
  });

  it("puts the calendar entitlement on the app that TCC attributes the prompt to", () => {
    // The hardened runtime will not prompt for a responsible process whose
    // signature lacks the entitlement; with it on the helper only, Connect
    // calendar got an instant "no" and no prompt (0.9.0-beta.6).
    const app = read("build-resources/entitlements.mac.plist");
    expect(app).toMatch(
      /<key>com\.apple\.security\.personal-information\.calendars<\/key>\s*<true\/>/,
    );
    expect(app).toMatch(
      /<key>com\.apple\.security\.personal-information\.addressbook<\/key>\s*<true\/>/,
    );
  });

  it("keeps calendar access off the inherited child policies", () => {
    for (const file of [
      "build-resources/entitlements.mac.inherit.plist",
      "build-resources/entitlements.mac.helper.plist",
      "build-resources/entitlements.mac.sidecar.plist",
      "build-resources/entitlements.mac.shortcut-helper.plist",
    ]) {
      expect(read(file)).not.toContain(
        "com.apple.security.personal-information.calendars",
      );
      expect(read(file)).not.toContain(
        "com.apple.security.personal-information.addressbook",
      );
    }
  });
});

describe("calendar helper Info.plist", () => {
  const infoPlist = read("build-resources/info.mac.calendar-helper.plist");

  it("carries both usage keys, because macOS 13 and 14 read different ones", () => {
    // macOS 13 is the support floor and reads NSCalendarsUsageDescription;
    // macOS 14 replaced it and terminates a process that asks for full access
    // without the new key. Shipping one shows half the range an empty prompt.
    expect(infoPlist).toContain("<key>NSCalendarsUsageDescription</key>");
    expect(infoPlist).toContain("<key>NSCalendarsFullAccessUsageDescription</key>");
    expect(infoPlist.split(CALENDAR_USAGE_DESCRIPTION).length - 1).toBe(2);
  });

  it("declares the macOS 13 floor and claims no other permission", () => {
    expect(infoPlist).toMatch(
      /<key>LSMinimumSystemVersion<\/key>\s*<string>13\.0<\/string>/,
    );
    expect(infoPlist).not.toContain("NSMicrophoneUsageDescription");
    expect(infoPlist).not.toContain("NSAppleEventsUsageDescription");
    expect(infoPlist).not.toContain("NSSpeechRecognitionUsageDescription");
  });
});

describe("scripts/build-native-calendar-helper.mjs", () => {
  const buildScript = read("scripts/build-native-calendar-helper.mjs");

  it("pins the macOS 13 deployment target rather than the host SDK's", () => {
    expect(buildScript).toContain('"arm64-apple-macosx13.0"');
    expect(buildScript).toContain('MACOSX_DEPLOYMENT_TARGET: "13.0"');
  });
});

describe("scripts/sign-macos.mjs", () => {
  /**
   * Run the real signing adapter in a child Node process.
   *
   * The module imports @electron/osx-sign at its top level, which does not
   * resolve under the renderer's test transform — the same reason
   * macos-apple-speech-helper.test.ts drives it this way.
   */
  function selectEntitlements(paths: Record<string, string>) {
    const signScriptUrl = pathToFileURL(
      path.join(repoRoot, "scripts/sign-macos.mjs"),
    ).href;
    const output = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `
          const { optionsForSignedFile } = await import(${JSON.stringify(signScriptUrl)});
          const inherited = () => ({ entitlements: "inherit.plist" });
          const targets = ${JSON.stringify(paths)};
          console.log(JSON.stringify(
            Object.fromEntries(
              Object.entries(targets).map(([key, filePath]) => [
                key,
                optionsForSignedFile(filePath, inherited),
              ]),
            ),
          ));
        `,
      ],
      { cwd: repoRoot, encoding: "utf8" },
    );
    return JSON.parse(output) as Record<string, { entitlements: string }>;
  }

  it("routes the calendar helper to its own entitlements, and nothing else", () => {
    const selected = selectEntitlements({
      calendarHelper: `/tmp/Plainsong.app/Contents/Resources/calendar-helper/${HELPER_NAME}`,
      app: "/tmp/Plainsong.app/Contents/MacOS/Plainsong",
      sidecar: "/tmp/Plainsong.app/Contents/Resources/sidecar/plainsong-sidecar",
      shortcutHelper:
        "/tmp/Plainsong.app/Contents/Resources/shortcut-helper/plainsong-native-shortcut-helper",
      genericHelper: "/tmp/Plainsong.app/Contents/Frameworks/Plainsong Helper.app",
    });

    expect(selected.calendarHelper.entitlements).toBe(
      path.join(repoRoot, "build-resources/entitlements.mac.calendar-helper.plist"),
    );
    for (const key of ["app", "sidecar", "shortcutHelper", "genericHelper"]) {
      expect(selected[key].entitlements).not.toContain("calendar-helper");
    }
  }, 30_000);
});

describe("electron-builder macOS packaging", () => {
  const config = read("electron-builder.yml");

  it("carries both calendar usage strings on the app bundle", () => {
    // TCC attributes a spawned helper's prompt to the responsible process —
    // the app — and reads the string from ITS Info.plist, so the pair has to
    // be here as well as in the helper.
    expect(config).toContain(
      `NSCalendarsUsageDescription: "${CALENDAR_USAGE_DESCRIPTION}"`,
    );
    expect(config).toContain(
      `NSCalendarsFullAccessUsageDescription: "${CALENDAR_USAGE_DESCRIPTION}"`,
    );
  });
});

describe("scripts/verify-packaged-native-helpers.mjs", () => {
  const gate = read("scripts/verify-packaged-native-helpers.mjs");

  it("requires an empty entitlement set for the packaged plainsong CLI", () => {
    // The `plainsong` CLI is a separate signature for the same reason the
    // shortcut helper is: it must not inherit the app's microphone, Apple
    // Events or library-validation entitlements. It is invokable by anything
    // on the machine and only ever reads the database read-only, so an
    // entitlement leaking into its signature would be handing out the app's
    // own privileges.
    expect(gate).toContain('requireEmptyEntitlements(paths.cli, "plainsong CLI")');
    expect(gate).toContain('requireEmptyEntitlements(paths.shortcutHelper, "shortcut helper")');
    expect(gate).toContain("must have an empty entitlement set");
    expect(gate).toContain('["plainsong CLI", paths.cli]');
  });

  it("checks the helper's entitlement set in both directions", () => {
    expect(gate).toContain("requireCalendarHelperEntitlements(paths.calendarHelper)");
    expect(gate).toContain("CALENDAR_HELPER_REQUIRED_ENTITLEMENT");
    for (const forbidden of [
      "com.apple.security.device.microphone",
      "com.apple.security.automation.apple-events",
      "com.apple.security.cs.disable-library-validation",
    ]) {
      expect(gate).toContain(forbidden);
    }
  });
});

describe("scripts/verify-macos-release-trust.ts", () => {
  const gate = read("scripts/verify-macos-release-trust.ts");

  it("holds the calendar helper to the app's signing identity", () => {
    for (const check of [
      "calendarHelperExecutablePresent",
      "calendarHelperSignatureValid",
      "calendarHelperUsesDeveloperId",
      "calendarHelperUsesHardenedRuntime",
      "calendarHelperHasSecureTimestamp",
      "calendarHelperTeamMatchesApp",
      "calendarHelperIsArm64",
    ]) {
      expect(gate).toContain(check);
    }
  });
});

describe("the calendar helper's privacy contract", () => {
  const helper = read("scripts/native-macos-calendar-helper.swift");

  /**
   * The shape of `EventPayload` IS the privacy promise.
   *
   * `docs/beta/PRIVACY-AND-CLOUD.md` tells the reader that a location and a
   * note never leave the helper — only http/https links inside them do — and
   * that an attendee list is the only prose it emits besides the title. That
   * promise is kept by the struct: a field that does not exist cannot be
   * encoded, however the emitting code is later rearranged. Nothing else in
   * the suite can run this file, so this reads it.
   */
  it("emits no location, notes or raw URL field on an event", () => {
    const payload = helper.match(
      /private struct EventPayload: Encodable \{([\s\S]*?)\n\}/,
    )?.[1];
    expect(payload, "EventPayload must be findable").toBeTruthy();

    const fields = [...(payload ?? "").matchAll(/^\s*let (\w+):/gm)].map(
      ([, name]) => name,
    );
    expect(fields).toEqual([
      "id",
      "title",
      "startsAt",
      "endsAt",
      "isAllDay",
      "calendarId",
      "calendarName",
      "conferenceUrls",
      "attendees",
    ]);
    for (const forbidden of ["location", "notes", "url", "structuredLocation"]) {
      expect(
        fields.some((field) => field.toLowerCase() === forbidden.toLowerCase()),
        `EventPayload must not carry ${forbidden}`,
      ).toBe(false);
    }
  });

  it("says which protocol it speaks in one place, and speaks it everywhere", () => {
    // The encode-failure line used to hard-code protocol_version 1 while the
    // constant said 2. It is emitted exactly when nothing else can be, so the
    // one message a caller gets from a broken helper announced a protocol the
    // helper does not speak.
    expect(helper).toMatch(/private let protocolVersion = 2\b/);
    const hardCoded = [...helper.matchAll(/"protocol_version":\s*(\d+)/g)];
    expect(
      hardCoded,
      `protocol_version must come from the constant, found: ${hardCoded
        .map(([match]) => match)
        .join(", ")}`,
    ).toEqual([]);
    expect(helper).toContain('"protocol_version":\\#(protocolVersion)');
  });
});
