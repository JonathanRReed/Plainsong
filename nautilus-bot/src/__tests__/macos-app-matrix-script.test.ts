import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  evaluateCandidateEvidenceProvenance,
  evaluateComponentEquivalence,
} from "../../scripts/lib/macos-component-equivalence.ts";

const repoRoot = path.resolve(import.meta.dirname, "../..");

const captureScript = fs.readFileSync(
  path.join(repoRoot, "scripts", "capture-packaged-macos-app-matrix-insertion.ts"),
  "utf8",
);
const dispatchSource = fs.readFileSync(
  path.join(repoRoot, "rust-sidecar", "src", "dispatch.rs"),
  "utf8",
);
const permissionsSource = fs.readFileSync(
  path.join(repoRoot, "rust-sidecar", "src", "permissions.rs"),
  "utf8",
);
const verifierScript = fs.readFileSync(
  path.join(repoRoot, "scripts", "verify-packaged-macos-app-matrix-insertion.ts"),
  "utf8",
);

describe("macOS app matrix insertion scripts", () => {
  it("keeps the pass carried by an external read-back, never by a self-report", () => {
    // The harness used to pass on three values the app reported about itself
    // ANDed with a typed human answer, and only the human answer spoke to
    // whether text landed anywhere. `pasted: true` in particular is not a
    // confirmation: paste_text_systemwide returns it as soon as CGEvent::post
    // returns, and CGEvent::post returns nothing. These assertions exist so
    // that arrangement cannot come back quietly.
    expect(verifierScript).toContain("forbiddenGatingChecks");
    for (const forbidden of [
      "manualObservationAccepted",
      "sidecarCommandCompleted",
      "frontmostMatchedTarget",
      "pasteReported",
    ]) {
      expect(verifierScript).toContain(forbidden);
    }

    // What must carry it instead: the sample read back out of the target
    // surface, the surface proven empty first, and the row's own application
    // confirmed frontmost by System Events.
    expect(verifierScript).toContain("readBackMatchedSample");
    expect(verifierScript).toContain("preInsertValue");
    expect(verifierScript).toContain("externalFrontmostMatchedTarget");
  });

  it("keeps insertion available only to the explicit packaged QA sidecar", () => {
    expect(captureScript).toContain('PLAINSONG_PACKAGED_QA_APP_MATRIX: "1"');
    expect(dispatchSource).toContain('"qa_smoke_test_cursor_insert" =>');
    expect(permissionsSource).toContain('var_os("PLAINSONG_PACKAGED_QA_APP_MATRIX")');
    expect(permissionsSource).toContain('Packaged app-matrix insertion is disabled');
  });

  it("accepts historical direct-sidecar evidence only through exact unsigned component equivalence", () => {
    const components = Object.fromEntries(
      ["sidecar", "shortcutHelper", "speechHelper"].map((name) => [
        name,
        {
          referenceUnsignedSha256: `${name}-hash`,
          candidateUnsignedSha256: `${name}-hash`,
          unsignedCodeIdentical: true,
        },
      ]),
    );
    const evaluation = evaluateComponentEquivalence({
      referenceApp: "/reference/Plainsong.app",
      candidateApp: "/candidate/Plainsong.app",
      referenceTrustPass: true,
      candidateTrustPass: true,
      sameSigningTeam: true,
      sameBundleIdentifier: true,
      components,
    });
    expect(evaluation.pass).toBe(true);

    const provenance = evaluateCandidateEvidenceProvenance({
      artifactAppPath: "/reference/Plainsong.app",
      artifactSidecarPath:
        "/reference/Plainsong.app/Contents/Resources/sidecar/plainsong-sidecar",
      candidateAppPath: "/candidate/Plainsong.app",
      equivalence: {
        pass: evaluation.pass,
        identity: {
          referenceApp: "/reference/Plainsong.app",
          candidateApp: "/candidate/Plainsong.app",
        },
        checks: evaluation.checks,
        components,
      },
    });

    expect(provenance).toMatchObject({
      valid: true,
      mode: "verified-unsigned-component-equivalence",
    });
  });

  it("binds same-path evidence to the exact packaged component bytes", () => {
    const componentDigests = {
      appAsar: "a".repeat(64),
      sidecar: "b".repeat(64),
      shortcutHelper: "c".repeat(64),
      speechHelper: "d".repeat(64),
    };

    expect(
      evaluateCandidateEvidenceProvenance({
        artifactAppPath: "/candidate/Plainsong.app",
        artifactSidecarPath:
          "/candidate/Plainsong.app/Contents/Resources/sidecar/plainsong-sidecar",
        candidateAppPath: "/candidate/Plainsong.app",
        artifactComponents: componentDigests,
        candidateComponents: componentDigests,
      }),
    ).toMatchObject({
      valid: true,
      mode: "exact-candidate-components",
    });

    expect(
      evaluateCandidateEvidenceProvenance({
        artifactAppPath: "/candidate/Plainsong.app",
        artifactSidecarPath:
          "/candidate/Plainsong.app/Contents/Resources/sidecar/plainsong-sidecar",
        candidateAppPath: "/candidate/Plainsong.app",
        artifactComponents: componentDigests,
        candidateComponents: {
          ...componentDigests,
          appAsar: "e".repeat(64),
        },
      }),
    ).toMatchObject({
      valid: false,
      mode: "stale-same-path-evidence",
    });
  });

  it("rejects an evidence transfer when the exact candidate sidecar differs", () => {
    const components = Object.fromEntries(
      ["sidecar", "shortcutHelper", "speechHelper"].map((name) => [
        name,
        {
          referenceUnsignedSha256: `${name}-reference`,
          candidateUnsignedSha256:
            name === "sidecar" ? `${name}-candidate` : `${name}-reference`,
          unsignedCodeIdentical: name !== "sidecar",
        },
      ]),
    );
    const evaluation = evaluateComponentEquivalence({
      referenceApp: "/reference/Plainsong.app",
      candidateApp: "/candidate/Plainsong.app",
      referenceTrustPass: true,
      candidateTrustPass: true,
      sameSigningTeam: true,
      sameBundleIdentifier: true,
      components,
    });
    expect(evaluation.pass).toBe(false);

    const provenance = evaluateCandidateEvidenceProvenance({
      artifactAppPath: "/reference/Plainsong.app",
      artifactSidecarPath:
        "/reference/Plainsong.app/Contents/Resources/sidecar/plainsong-sidecar",
      candidateAppPath: "/candidate/Plainsong.app",
      equivalence: {
        pass: evaluation.pass,
        identity: {
          referenceApp: "/reference/Plainsong.app",
          candidateApp: "/candidate/Plainsong.app",
        },
        checks: evaluation.checks,
        components,
      },
    });
    expect(provenance.valid).toBe(false);
  });
});
