import assert from "node:assert/strict";
import { test } from "node:test";

import { largeFleetScenario, meterRegressionScenario } from "../src/scenarios.ts";
import { runFleetSimulation } from "../src/simulation.ts";

test("the 2,000-station scenario is reproducible and passes its thresholds", () => {
  const first = runFleetSimulation(largeFleetScenario);
  const second = runFleetSimulation(largeFleetScenario);

  assert.deepEqual(first, second);
  assert.equal(first.decision, "PASSED");
  assert.equal(first.metrics.stationCount, 2_000);
  assert.equal(first.metrics.connectorCount, 4_000);
  assert.ok(first.metrics.attemptedSessions > 7_900);
  assert.ok(first.metrics.generatedMeterSampleCount > 189_000);
  assert.ok(first.assertions.every(({ passed }) => passed));
});

test("reports missing actions and decreasing energy readings", () => {
  const result = runFleetSimulation(meterRegressionScenario);

  assert.equal(result.decision, "FAILED");
  assert.ok(result.unsupportedRequiredActions.includes("MeterValues"));
  assert.ok(result.metrics.meterRegressionCount > 0);
  assert.ok(result.assertions.some(({ key, passed }) => key === "monotonicMeters" && !passed));
});

test("reports the simulated acknowledgement delay at the 95th percentile", () => {
  const result = runFleetSimulation({
    ...largeFleetScenario,
    injectedFaultRatesBasisPoints: {
      ...largeFleetScenario.injectedFaultRatesBasisPoints,
      delayedCommand: 10_000,
    },
  });

  assert.equal(result.metrics.p95CommandAcknowledgementMs, 5_000);
  assert.equal(result.decision, "FAILED");
});

test("rejects out-of-range fleet sizes and workloads before running", () => {
  for (const fleet of [
    { ...largeFleetScenario.fleet, stationCount: 100_001 },
    { ...largeFleetScenario.fleet, meterSamplesPerSession: 1_251 },
  ]) {
    assert.throws(
      () => runFleetSimulation({ ...largeFleetScenario, fleet }),
      /Fleet simulation scenario is invalid/,
    );
  }
});
