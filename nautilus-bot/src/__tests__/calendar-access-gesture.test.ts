import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Calendar access must never be asked for without a user gesture.
 *
 * The behavioural tests cover what the runtime does when it is called. This
 * file covers the thing a behavioural test cannot: that nothing ANYWHERE calls
 * the prompting path off a mount, an interval, or a bootstrap step. It reads
 * the source, because "no code path from launch to a TCC dialog" is a property
 * of the whole tree rather than of any one function.
 *
 * If a legitimate new caller appears, add it to the allowlist below and say why
 * it is gesture-bound. Do not widen the scan.
 */

/**
 * Derived from this file's own location rather than from `process.cwd()`.
 *
 * The scan below turns absolute paths into repo-relative ones and compares them
 * against a literal allowlist, so a working directory that is not the repo root
 * would report every allowed file as an offender. `cwd` is process-global and
 * vitest runs these files on a shared thread pool; this is one fewer thing that
 * can be true only most of the time.
 */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function read(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), "utf8");
}

function sourceFiles(relativeDir: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.tsx?$/.test(entry)) continue;
      // Tests are allowed to name the prompting path; that is their job.
      if (full.includes(`${path.sep}__tests__${path.sep}`)) continue;
      found.push(path.relative(repoRoot, full));
    }
  };
  walk(path.join(repoRoot, relativeDir));
  return found;
}

/** The only renderer modules permitted to name the prompting call. */
const ALLOWED_RENDERER_CALLERS = new Set([
  // Declares it.
  path.join("src", "lib", "backend", "calendar.ts"),
  // Wraps it in `connect`, which only the cue's onClick reaches.
  path.join("src", "hooks", "use-calendar-events.ts"),
]);

describe("calendar access is never requested without a user gesture", () => {
  it("is named by only two renderer modules", () => {
    const scanned = [...sourceFiles("src"), ...sourceFiles("electron")];
    // Guard the scan itself: an empty or truncated walk would make every
    // assertion below vacuously true.
    expect(scanned).toContain(path.join("src", "hooks", "use-calendar-events.ts"));

    const offenders = scanned.filter(
      (file) =>
        read(file).includes("requestCalendarAccess") &&
        !ALLOWED_RENDERER_CALLERS.has(file),
    );

    expect(offenders, "unexpected callers of the prompting path").toEqual([]);
  });

  it("calls it from `connect`, never from an effect", () => {
    const hook = read("src/hooks/use-calendar-events.ts");
    const calls = hook.match(/requestCalendarAccess\(/g) ?? [];
    expect(calls).toHaveLength(1);

    const callIndex = hook.indexOf("requestCalendarAccess(");
    const connectIndex = hook.lastIndexOf("connect: async", callIndex);
    const effectIndex = hook.lastIndexOf("useEffect(", callIndex);

    expect(connectIndex).toBeGreaterThanOrEqual(0);
    // The nearest enclosing construct is `connect`, not an effect: an effect
    // that opened above this call would put a permission dialog on mount.
    expect(connectIndex).toBeGreaterThan(effectIndex);
  });

  it("polls with the read that cannot prompt", () => {
    const hook = read("src/hooks/use-calendar-events.ts");
    const effectStart = hook.indexOf(
      "useEffect(() => {\n    if (!enabled || disconnectedSetting !== false) return;",
    );
    expect(effectStart).toBeGreaterThan(-1);
    const effectBody = hook.slice(
      effectStart,
      hook.indexOf("}, [enabled, disconnectedSetting]);", effectStart),
    );

    expect(effectBody).toContain("getCalendarSnapshot");
    expect(effectBody).not.toContain("requestCalendarAccess");
    expect(effectBody).not.toContain("connect(");
  });

  it("reaches `connect` only from a click handler", () => {
    // The Connect card is shared by the Meetings header and Settings, so it
    // is the one place that may invoke `connect`.
    const offenders = sourceFiles("src").filter(
      (file) =>
        (/\.connect\(\)/.test(read(file)) || /calendar\.connect\(/.test(read(file))) &&
        file !== path.join("src", "components", "meetings", "calendar-access-card.tsx") &&
        file !== path.join("src", "components", "settings", "name-sources-setting.tsx"),
    );
    expect(offenders, "unexpected callers of calendar.connect()").toEqual([]);

    const spelling = read("src/components/settings/name-sources-setting.tsx");
    expect(spelling).toContain("onCheckedChange={(enabled) => void changeCalendar(enabled)}");
    expect(spelling.indexOf("calendar.connect({ reconnect: true })")).toBeLessThan(
      spelling.indexOf("writeCalendarDisconnected(false)"),
    );
    const effect = spelling.slice(spelling.indexOf("useEffect("));
    expect(effect).not.toContain("calendar.connect(");
    const card = read("src/components/meetings/calendar-access-card.tsx");
    const invocations = [...card.matchAll(/calendar\.connect\(\)/g)];
    expect(invocations).toHaveLength(1);

    const index = invocations[0].index ?? 0;
    const preceding = card.slice(Math.max(0, index - 200), index);
    expect(preceding).toContain("onClick");
  });

  it("gates the main-process command on a consumed gesture", () => {
    const main = read("electron/main.ts");
    const caseStart = main.indexOf('case "request_calendar_access": {');
    expect(caseStart).toBeGreaterThan(-1);
    const caseBody = main.slice(caseStart, main.indexOf("\n    }", caseStart));

    // The same guard the storage-location pickers use: main window only, and
    // a single-use gesture consumed BEFORE the dialog can open.
    const guardIndex = caseBody.indexOf("requireMainWindowGesture(");
    const requestIndex = caseBody.indexOf("requestAccess(");
    expect(guardIndex).toBeGreaterThan(-1);
    expect(requestIndex).toBeGreaterThan(guardIndex);
  });

  it("leaves the snapshot command ungated, because it cannot prompt", () => {
    // Stated as an expectation rather than left implicit: if reading ever
    // becomes able to prompt, this test is the thing that has to change too.
    const main = read("electron/main.ts");
    const caseStart = main.indexOf('case "get_calendar_snapshot": {');
    const caseBody = main.slice(caseStart, main.indexOf("\n    }", caseStart));

    expect(caseBody).toContain("readSnapshot(");
    expect(caseBody).not.toContain("requestAccess(");
  });

  it("keeps the Swift helper's only prompting call in its request mode", () => {
    const swift = read("scripts/native-macos-calendar-helper.swift");

    // Two request APIs, one per macOS generation, both inside requestAccess().
    const requestStart = swift.indexOf("private func requestAccess()");
    const requestEnd = swift.indexOf("// MARK: - Events", requestStart);
    expect(requestStart).toBeGreaterThan(-1);
    const requestBody = swift.slice(requestStart, requestEnd);

    for (const api of ["requestFullAccessToEvents", "requestAccess(to: .event)"]) {
      expect(swift.split(api).length - 1).toBe(1);
      expect(requestBody).toContain(api);
    }

    // And the reading modes consult the stored status, which does not prompt.
    const eventsStart = swift.indexOf("private func loadEvents(");
    const eventsBody = swift.slice(eventsStart, swift.indexOf("// MARK: - Entry point"));
    expect(eventsBody).toContain("currentAuthorization()");
    expect(eventsBody).not.toContain("requestFullAccessToEvents");
    expect(eventsBody).not.toContain("requestAccess(to:");
  });

  it("keeps the helper read-only", () => {
    // A read-only entitlement is a claim about intent; this is the claim
    // about the code. EventKit's write surface must not appear at all.
    const swift = read("scripts/native-macos-calendar-helper.swift");
    for (const writeApi of [
      "EKEvent(",
      ".save(",
      ".remove(",
      "saveEvent",
      "removeEvent",
      "commit(",
    ]) {
      expect(swift).not.toContain(writeApi);
    }
  });
});
