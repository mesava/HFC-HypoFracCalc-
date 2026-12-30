import { describe, expect, it } from "vitest";
import raw from "./fixtures/biort_dvh_context_v0_1.json?raw";
import {
  assessDvhResearchContext,
  inspectDvhContextShape,
  type DvhResearchStatus,
  type DvhSourceContextV1,
} from "../src/research/dvhSourceContextContract.js";

// Independent expectations. BioRT supplies metadata only, never its own verdict.
const cases = JSON.parse(raw) as Record<string, DvhSourceContextV1>;
const noClinicalDecision = {
  clinicalUseApproved: false, canAutoEnforce: false,
  patientRiskCalculated: false, doseVolumeLimitChecked: false,
};
const noAlignment = [
  "geometry-registration-qa-incomplete", "cumulative-dvh-provenance-unverified",
  "dvh-volume-normalization-unknown", "dvh-binning-or-interpolation-unknown",
];
const expected: Record<string, [DvhResearchStatus, string[]]> = {
  "lung-v20": ["source-metadata-compatible", ["metadata-only-no-dose-volume-or-clinical-comparison"]],
  "missing-roi-review": ["indeterminate", [
    "roi-definition-not-reviewed", "contour-basis-not-provided", "source-reporting-contour-not-provided",
  ]],
  "missing-frame": ["indeterminate", noAlignment],
  "frame-mismatch": ["incompatible", ["geometry-or-mask-qa-failed", ...noAlignment]],
  "unknown-course": ["indeterminate", [
    "dose-basis-unknown", "treatment-phase-count-unknown", "simultaneous-phase-accumulation-not-supported",
    "intercourse-dose-accumulation-not-supported", "fraction-count-not-provided", "prior-rt-not-provided",
    "technique-not-provided", "source-cohort-not-provided", "source-population-not-reviewed",
  ]],
  "two-phases": ["indeterminate", [
    "multiphase-voxel-dose-not-supported", "simultaneous-phase-accumulation-not-supported",
  ]],
  "optic-dmax": ["indeterminate", ["dmax-definition-not-source-comparable"]],
  "vessel-dcc": ["indeterminate", ["near-max-dcc-dvh-provenance-insufficient"]],
  "unselected-rx": ["incompatible", [
    "dvh-volume-unit-mismatch", "explicit-prescription-target-required",
    "prescription-dose-not-provided", "source-contour-study-heterogeneity",
  ]],
};

describe("P7.4 BioRT synthetic DVH metadata", () => {
  it("covers the entire .NET corpus", () => {
    expect(Object.keys(cases).sort()).toEqual(Object.keys(expected).sort());
  });

  for (const [id, [status, reasons]] of Object.entries(expected)) {
    it(id, () => {
      const payload = cases[id]!;
      expect(inspectDvhContextShape(payload)).toEqual([]);
      expect(payload.producer).toBe("BioRT");
      expect(assessDvhResearchContext(payload)).toEqual({ status, reasons, ...noClinicalDecision });
      const dvh = payload.measurement.dvh;
      if (id === "frame-mismatch" || id === "missing-frame") {
        expect(dvh.sampledVolumeCc).toBeNull();
        expect(dvh.curve).toBe("unknown");
        expect(payload.geometry.maskQa).toBe("unknown");
      } else {
        expect(dvh).toEqual({
          curve: "cumulative", volumeNormalization: "relative-percent",
          doseBinWidthGy: 0.1, sampledVolumeCc: 0.75,
          interpolation: id === "optic-dmax" ? "none" : id === "vessel-dcc" ? "step" : "linear",
          maxDefinition: "sampled-voxel-maximum", maxDefinitionReviewed: false,
        });
      }
    });
  }

  it("rejects the five malformed variants also tested against the schema in BioRT", () => {
    const base = cases["lung-v20"]!;
    const { roi, measurement } = base;
    const incomplete: Partial<typeof roi> = { ...roi };
    delete incomplete.sourceModelContour;
    for (const invalid of [
      { ...base, dataClass: "patient" },
      { ...base, roi: { ...roi, patientId: "forbidden" } },
      { ...base, roi: incomplete },
      { ...base, measurement: { ...measurement, dvh: { ...measurement.dvh, doseBinWidthGy: 0 } } },
      { ...base, measurement: { ...measurement, metric: { ...measurement.metric, customLabel: "V(Rx dose)" } } },
    ]) {
      const reasons = inspectDvhContextShape(invalid);
      expect(reasons.length).toBeGreaterThan(0);
      expect(assessDvhResearchContext(invalid)).toEqual({ status: "invalid-contract", reasons, ...noClinicalDecision });
    }
  });
});
