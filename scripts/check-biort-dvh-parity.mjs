// Local, offline comparison of two checkouts and the synthetic .NET stdout.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

const [, , bioRoot, generated] = process.argv;
if (process.argv.length !== 4) {
  throw new Error("Usage: node scripts/check-biort-dvh-parity.mjs <BioRT-root> <synthetic-output.json>");
}
const read = file => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const fixtures = "biort_dvh_context_v0_1.json";
const schema = "hfc-dvh-context-v0.1.0.schema.json";
const hfc = read(new URL("../tests/fixtures/" + fixtures, import.meta.url));
for (const [label, expected, actual] of [
  ["schema", read(new URL("../docs/contracts/" + schema, import.meta.url)), read(join(bioRoot, "validation", schema))],
  ["fixtures", hfc, read(join(bioRoot, "validation", fixtures))],
  ["export", hfc, read(generated)],
]) {
  if (!isDeepStrictEqual(expected, actual)) throw new Error("BioRT/HFC mismatch: " + label);
}
console.log("Matching schema, fixtures and export. Synthetic contexts: " + Object.keys(hfc).length);
