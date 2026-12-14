import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

function validateChangedRegion(change) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "cabletow-validation-"));
  try {
    fs.cpSync(new URL("./regions/", import.meta.url), path.join(directory, "regions"), { recursive: true });
    fs.copyFileSync(new URL("./validate-resources.mjs", import.meta.url), path.join(directory, "validate-resources.mjs"));
    const file = path.join(directory, "regions/antelope-valley.json");
    const region = JSON.parse(fs.readFileSync(file, "utf8"));
    change(region);
    fs.writeFileSync(file, JSON.stringify(region));
    const result = spawnSync(process.execPath, ["validate-resources.mjs"], { cwd: directory, encoding: "utf8" });
    assert.equal(result.status, 1, "Invalid referral data should fail validation");
    return result.stderr;
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test("a starting point must identify an existing service", () => {
  const errors = validateChangedRegion((region) => { region.startingPoints.Food = "Missing service"; });
  assert.match(errors, /regions\/antelope-valley.json: startingPoints.Food/);
  assert.match(errors, /Use the exact name/);
});

test("a starting point must actually serve the selected category", () => {
  const errors = validateChangedRegion((region) => { region.startingPoints.Food = region.items[0].name; });
  assert.match(errors, /startingPoints.Food/);
});

test("general referral contacts cannot become category recommendations", () => {
  const errors = validateChangedRegion((region) => { region.startingPoints.Food = "Community referral line"; });
  assert.match(errors, /General referral lines belong in the start panel/);
});

test("need-specific instructions require the referral's own category", () => {
  const errors = validateChangedRegion((region) => { region.items[0].instructionsByNeed.Food = "Ask about food"; });
  assert.match(errors, /Referral 1.*instructionsByNeed.Food.*categories array/);
});

test("need-specific instructions cannot be empty", () => {
  const errors = validateChangedRegion((region) => { region.items[0].instructionsByNeed.Housing = ""; });
  assert.match(errors, /instructionsByNeed.Housing.*nonempty instructions/);
});

test("structured published information must be meaningful text", () => {
  const errors = validateChangedRegion((region) => { region.items[0].hours = 24; region.items[0].eligibility = ""; });
  assert.match(errors, /hours.*quoted string/);
  assert.match(errors, /eligibility.*nonempty value/);
});

test("recommendations use a named object rather than an anonymous list", () => {
  const errors = validateChangedRegion((region) => { region.startingPoints = []; });
  assert.match(errors, /startingPoints.*JSON object with named fields/);
});
