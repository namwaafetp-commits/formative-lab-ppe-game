import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { labCases } from "../exam-simulator/content.mjs";
import { stationSteps } from "../exam-simulator/scoring.mjs";
import { wornGearFromRun } from "./avatar.mjs";
import { applyDecoyHit, applyStepOutcome, createRun, evaluateRun, useHint } from "./engine.mjs";

const data = JSON.parse(await readFile(new URL("../exam-simulator-data.json", import.meta.url), "utf8"));

// 1. Flawless full shift (Don -> Lab -> Doff) earns Rank S and 133/133 rubric points.
const perfectRun = createRun({ missionId: "shift", profile: "noGlasses", caseId: "covid" });
for (const step of stationSteps(data.ppe.stations[0], "noGlasses")) {
  const answers = Object.fromEntries(step.criteria.map(c => [c.id, 0]));
  perfectRun.donEntries.push({ stepId: step.id, answers, decoys: [] });
  applyStepOutcome(perfectRun, { perfect: true, earned: 5, max: 5, label: step.title, detail: "" });
}
assert.equal(wornGearFromRun(perfectRun, "don").shield, true);
assert.equal(wornGearFromRun(perfectRun, "don").n95, true);

for (const task of labCases.covid.tasks) {
  if (task.kit) perfectRun.labEntries.push({ kit: [...task.kit] });
  else if (task.specimen || task.answer) perfectRun.labEntries.push({ selected: task.specimen ?? task.answer });
  else perfectRun.labEntries.push({ object: task.object, choice: 0 });
  applyStepOutcome(perfectRun, { perfect: true, earned: 2, max: 2, label: task.title, detail: "" });
}

for (const step of stationSteps(data.ppe.stations[1], "noGlasses")) {
  const answers = Object.fromEntries(step.criteria.map(c => [c.id, 0]));
  perfectRun.doffEntries.push({ stepId: step.id, answers, decoys: [] });
  applyStepOutcome(perfectRun, { perfect: true, earned: 5, max: 5, label: step.title, detail: "" });
}
assert.equal(wornGearFromRun(perfectRun, "doff").n95, false);

const perfectSummary = evaluateRun(perfectRun, data, labCases);
assert.equal(perfectSummary.rubricEarned, 133);
assert.equal(perfectSummary.rubricMax, 133);
assert.equal(perfectSummary.rank, "S");
assert.equal(perfectSummary.integrity, 100);
assert.ok(perfectSummary.bonusPoints > 0);
assert.ok(perfectSummary.badges.some(b => b.title === "ZERO BREACH"));
assert.ok(perfectSummary.badges.some(b => b.title === "PERFECT RUBRIC"));

// 2. Hint lifeline decrements cleanly.
const hintRun = createRun({ missionId: "ppe" });
assert.equal(useHint(hintRun, "mask"), true);
assert.equal(hintRun.hintsLeft, 1);
assert.equal(useHint(hintRun, "mask"), false); // same target doesn't double-spend
assert.equal(useHint(hintRun, "boots"), true);
assert.equal(useHint(hintRun, "gloves"), false); // out of hints

// 3. Decoy hits and repeated failures drop Integrity to 0 -> Rank F (Breach).
const breachRun = createRun({ missionId: "ppe", profile: "glasses" });
for (let i = 0; i < 9; i++) applyDecoyHit(breachRun, "surgical-mask", "Surgical", "Wrong");
const breachSummary = evaluateRun(breachRun, data, labCases);
assert.equal(breachSummary.integrity, 0);
assert.equal(breachSummary.rank, "F");

console.log("All game-simulator engine checks passed.");
