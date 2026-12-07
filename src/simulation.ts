export const SIMULATION_ENGINE_VERSION = "1.0.0";

export const REQUIRED_OCPP_16_ACTIONS = [
  "Authorize",
  "BootNotification",
  "ChangeAvailability",
  "Heartbeat",
  "MeterValues",
  "RemoteStartTransaction",
  "RemoteStopTransaction",
  "Reset",
  "StartTransaction",
  "StatusNotification",
  "StopTransaction",
] as const;

export type FleetSimulationScenario = Readonly<{
  schemaVersion: "1.0.0";
  scenarioVersion: string;
  id: string;
  name: string;
  description: string;
  seed: number;
  startsAt: string;
  timeZone: string;
  durationSeconds: number;
  candidate: Readonly<{
    manufacturer: string;
    model: string;
    firmwareVersion: string;
    ocppVersion: "1.6J";
    declaredActions: readonly string[];
    evseCount: number;
    connectorsPerEvse: number;
    ratedPowerW: number;
  }>;
  fleet: Readonly<{
    stationCount: number;
    sessionsPerStation: number;
    meterSamplesPerSession: number;
  }>;
  injectedFaultRatesBasisPoints: Readonly<{
    bootRejected: number;
    connectionDrop: number;
    commandRejected: number;
    delayedCommand: number;
    decreasingMeter: number;
    missingStopTransaction: number;
  }>;
  acceptance: Readonly<{
    minimumBootSuccessBasisPoints: number;
    minimumSessionCompletionBasisPoints: number;
    maximumCommandRejectionBasisPoints: number;
    maximumP95CommandAcknowledgementMs: number;
    requireMonotonicMeters: boolean;
  }>;
}>;

export type FleetSimulationAssertion = Readonly<{
  key: string;
  passed: boolean;
  actual: number | boolean;
  expected: string;
}>;

export type FleetSimulationRunResult = Readonly<{
  engineVersion: typeof SIMULATION_ENGINE_VERSION;
  scenarioId: string;
  scenarioVersion: string;
  seed: number;
  startsAt: string;
  completedAt: string;
  timeZone: string;
  resultClassification: "SIMULATED_ESTIMATE";
  decision: "PASSED" | "FAILED";
  candidate: FleetSimulationScenario["candidate"];
  metrics: Readonly<{
    stationCount: number;
    connectorCount: number;
    attemptedSessions: number;
    completedSessions: number;
    bootSuccessBasisPoints: number;
    sessionCompletionBasisPoints: number;
    commandRejectionBasisPoints: number;
    p95CommandAcknowledgementMs: number;
    meterRegressionCount: number;
    reconnectCount: number;
    generatedMeterSampleCount: number;
  }>;
  unsupportedRequiredActions: readonly string[];
  assertions: readonly FleetSimulationAssertion[];
}>;

export function runFleetSimulation(
  scenario: FleetSimulationScenario,
): FleetSimulationRunResult {
  validateScenario(scenario);
  const random = createDeterministicRandom(scenario.seed);
  let successfulBoots = 0;
  let attemptedSessions = 0;
  let completedSessions = 0;
  let rejectedCommands = 0;
  let commandCount = 0;
  let meterRegressionCount = 0;
  let reconnectCount = 0;
  let generatedMeterSampleCount = 0;
  const acknowledgementHistogram = new Uint32Array(5_001);

  for (let station = 0; station < scenario.fleet.stationCount; station += 1) {
    const bootRejected = occurs(random, scenario.injectedFaultRatesBasisPoints.bootRejected);
    if (!bootRejected) successfulBoots += 1;
    const connectionDropped = occurs(random, scenario.injectedFaultRatesBasisPoints.connectionDrop);
    if (connectionDropped) reconnectCount += 1;
    if (bootRejected) continue;

    for (let session = 0; session < scenario.fleet.sessionsPerStation; session += 1) {
      attemptedSessions += 1;
      for (let command = 0; command < 2; command += 1) {
        commandCount += 1;
        if (occurs(random, scenario.injectedFaultRatesBasisPoints.commandRejected)) {
          rejectedCommands += 1;
        }
        const delayed = occurs(random, scenario.injectedFaultRatesBasisPoints.delayedCommand);
        const acknowledgementMs = delayed ? 5_000 : 120 + Math.floor(random() * 280);
        acknowledgementHistogram[acknowledgementMs] += 1;
      }

      let previousMeterWh = 10_000;
      for (let sample = 0; sample < scenario.fleet.meterSamplesPerSession; sample += 1) {
        generatedMeterSampleCount += 1;
        const incrementWh = 80 + Math.floor(random() * 420);
        const decreasing = occurs(random, scenario.injectedFaultRatesBasisPoints.decreasingMeter);
        const nextMeterWh = decreasing
          ? Math.max(0, previousMeterWh - incrementWh)
          : previousMeterWh + incrementWh;
        if (nextMeterWh < previousMeterWh) meterRegressionCount += 1;
        previousMeterWh = nextMeterWh;
      }
      if (!occurs(random, scenario.injectedFaultRatesBasisPoints.missingStopTransaction)) {
        completedSessions += 1;
      }
    }
  }

  const unsupportedRequiredActions = REQUIRED_OCPP_16_ACTIONS.filter(
    (action) => !scenario.candidate.declaredActions.includes(action),
  );
  const bootSuccessBasisPoints = basisPoints(successfulBoots, scenario.fleet.stationCount);
  const sessionCompletionBasisPoints = basisPoints(completedSessions, attemptedSessions);
  const commandRejectionBasisPoints = basisPoints(rejectedCommands, commandCount);
  const p95CommandAcknowledgementMs = p95AcknowledgementMs(acknowledgementHistogram, commandCount);
  const assertions: FleetSimulationAssertion[] = [
    assertion(
      "requiredOcpp16Actions",
      unsupportedRequiredActions.length === 0,
      unsupportedRequiredActions.length === 0,
      "all required OCPP 1.6J actions declared",
    ),
    assertion(
      "bootSuccessBasisPoints",
      bootSuccessBasisPoints >= scenario.acceptance.minimumBootSuccessBasisPoints,
      bootSuccessBasisPoints,
      `>= ${scenario.acceptance.minimumBootSuccessBasisPoints}`,
    ),
    assertion(
      "sessionCompletionBasisPoints",
      sessionCompletionBasisPoints >= scenario.acceptance.minimumSessionCompletionBasisPoints,
      sessionCompletionBasisPoints,
      `>= ${scenario.acceptance.minimumSessionCompletionBasisPoints}`,
    ),
    assertion(
      "commandRejectionBasisPoints",
      commandRejectionBasisPoints <= scenario.acceptance.maximumCommandRejectionBasisPoints,
      commandRejectionBasisPoints,
      `<= ${scenario.acceptance.maximumCommandRejectionBasisPoints}`,
    ),
    assertion(
      "p95CommandAcknowledgementMs",
      p95CommandAcknowledgementMs <= scenario.acceptance.maximumP95CommandAcknowledgementMs,
      p95CommandAcknowledgementMs,
      `<= ${scenario.acceptance.maximumP95CommandAcknowledgementMs}`,
    ),
    assertion(
      "monotonicMeters",
      !scenario.acceptance.requireMonotonicMeters || meterRegressionCount === 0,
      meterRegressionCount === 0,
      "no decreasing meter values",
    ),
  ];
  const completedAt = new Date(
    Date.parse(scenario.startsAt) + scenario.durationSeconds * 1_000,
  ).toISOString();
  const metrics = Object.freeze({
    stationCount: scenario.fleet.stationCount,
    connectorCount:
      scenario.fleet.stationCount *
      scenario.candidate.evseCount *
      scenario.candidate.connectorsPerEvse,
    attemptedSessions,
    completedSessions,
    bootSuccessBasisPoints,
    sessionCompletionBasisPoints,
    commandRejectionBasisPoints,
    p95CommandAcknowledgementMs,
    meterRegressionCount,
    reconnectCount,
    generatedMeterSampleCount,
  });
  return Object.freeze({
    engineVersion: SIMULATION_ENGINE_VERSION,
    scenarioId: scenario.id,
    scenarioVersion: scenario.scenarioVersion,
    seed: scenario.seed,
    startsAt: scenario.startsAt,
    completedAt,
    timeZone: scenario.timeZone,
    resultClassification: "SIMULATED_ESTIMATE",
    decision: assertions.every(({ passed }) => passed) ? "PASSED" : "FAILED",
    candidate: Object.freeze({
      ...scenario.candidate,
      declaredActions: Object.freeze([...scenario.candidate.declaredActions]),
    }),
    metrics,
    unsupportedRequiredActions: Object.freeze(unsupportedRequiredActions),
    assertions: Object.freeze(assertions),
  });
}

function validateScenario(scenario: FleetSimulationScenario): void {
  const { candidate, fleet, acceptance } = scenario;
  const completedAt = Date.parse(scenario.startsAt) + scenario.durationSeconds * 1_000;
  const sampleCount = fleet.stationCount * fleet.sessionsPerStation * fleet.meterSamplesPerSession;
  const connectorCount = fleet.stationCount * candidate.evseCount * candidate.connectorsPerEvse;
  if (
    scenario.schemaVersion !== "1.0.0" ||
    scenario.scenarioVersion.trim().length === 0 ||
    scenario.id.trim().length === 0 ||
    scenario.name.trim().length === 0 ||
    !Number.isSafeInteger(scenario.seed) ||
    !Number.isFinite(Date.parse(scenario.startsAt)) ||
    scenario.timeZone.trim().length === 0 ||
    !isPositiveInteger(scenario.durationSeconds) ||
    !Number.isFinite(new Date(completedAt).getTime()) ||
    candidate.ocppVersion !== "1.6J" ||
    !Array.isArray(candidate.declaredActions) ||
    candidate.declaredActions.some((action) => typeof action !== "string") ||
    !Number.isSafeInteger(connectorCount) ||
    sampleCount > 10_000_000 ||
    candidate.manufacturer.trim().length === 0 ||
    candidate.model.trim().length === 0 ||
    candidate.firmwareVersion.trim().length === 0 ||
    !isPositiveInteger(candidate.evseCount) ||
    !isPositiveInteger(candidate.connectorsPerEvse) ||
    !isPositiveInteger(candidate.ratedPowerW) ||
    !isPositiveInteger(fleet.stationCount) ||
    fleet.stationCount > 100_000 ||
    !isPositiveInteger(fleet.sessionsPerStation) ||
    !isPositiveInteger(fleet.meterSamplesPerSession)
  ) {
    throw new TypeError("Fleet simulation scenario is invalid");
  }
  const faults = scenario.injectedFaultRatesBasisPoints;
  const rates = [
    faults.bootRejected,
    faults.connectionDrop,
    faults.commandRejected,
    faults.delayedCommand,
    faults.decreasingMeter,
    faults.missingStopTransaction,
  ];
  if (!rates.every(isBasisPoints)) {
    throw new TypeError("Fleet simulation fault rate is invalid");
  }
  if (
    !isBasisPoints(acceptance.minimumBootSuccessBasisPoints) ||
    !isBasisPoints(acceptance.minimumSessionCompletionBasisPoints) ||
    !isBasisPoints(acceptance.maximumCommandRejectionBasisPoints) ||
    !isPositiveInteger(acceptance.maximumP95CommandAcknowledgementMs) ||
    typeof acceptance.requireMonotonicMeters !== "boolean"
  ) {
    throw new TypeError("Fleet simulation acceptance threshold is invalid");
  }
}

function assertion(
  key: string,
  passed: boolean,
  actual: number | boolean,
  expected: string,
): FleetSimulationAssertion {
  return Object.freeze({ key, passed, actual, expected });
}

function basisPoints(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : Math.round((numerator * 10_000) / denominator);
}

function p95AcknowledgementMs(histogram: Uint32Array, count: number): number {
  if (count === 0) return 0;
  const rank = Math.ceil(0.95 * count);
  let cumulativeCount = 0;
  for (const [milliseconds, frequency] of histogram.entries()) {
    cumulativeCount += frequency;
    if (cumulativeCount >= rank) return milliseconds;
  }
  throw new Error("Acknowledgement histogram count does not match the command count");
}

function isBasisPoints(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 10_000;
}

function occurs(random: () => number, rateBasisPoints: number): boolean {
  return Math.floor(random() * 10_000) < rateBasisPoints;
}

function createDeterministicRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}

function isPositiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}
