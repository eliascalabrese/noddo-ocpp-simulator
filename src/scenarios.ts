import {
  REQUIRED_OCPP_16_ACTIONS,
  type FleetSimulationScenario,
} from "./simulation.ts";

export const largeFleetScenario: FleetSimulationScenario = {
  schemaVersion: "1.0.0",
  scenarioVersion: "1.0.0",
  id: "large-fleet",
  name: "Large fleet compatibility",
  description:
    "Deterministic offline compatibility estimate for a candidate OCPP 1.6J profile.",
  seed: 2_027_041,
  startsAt: "2027-01-12T12:00:00.000Z",
  timeZone: "America/Argentina/Buenos_Aires",
  durationSeconds: 86_400,
  candidate: {
    manufacturer: "Example Charger Co.",
    model: "Simulated AC-22",
    firmwareVersion: "1.0.0-simulated",
    ocppVersion: "1.6J",
    declaredActions: REQUIRED_OCPP_16_ACTIONS,
    evseCount: 2,
    connectorsPerEvse: 1,
    ratedPowerW: 22_000,
  },
  fleet: {
    stationCount: 2_000,
    sessionsPerStation: 4,
    meterSamplesPerSession: 24,
  },
  injectedFaultRatesBasisPoints: {
    bootRejected: 5,
    connectionDrop: 100,
    commandRejected: 5,
    delayedCommand: 10,
    decreasingMeter: 0,
    missingStopTransaction: 5,
  },
  acceptance: {
    minimumBootSuccessBasisPoints: 9_980,
    minimumSessionCompletionBasisPoints: 9_980,
    maximumCommandRejectionBasisPoints: 20,
    maximumP95CommandAcknowledgementMs: 500,
    requireMonotonicMeters: true,
  },
};

export const meterRegressionScenario: FleetSimulationScenario = {
  ...largeFleetScenario,
  id: "meter-regression",
  name: "Meter regression and missing OCPP actions",
  description: "Demonstrates diagnostics for backwards meter readings and missing actions.",
  candidate: {
    ...largeFleetScenario.candidate,
    declaredActions: ["BootNotification", "Heartbeat"],
  },
  injectedFaultRatesBasisPoints: {
    ...largeFleetScenario.injectedFaultRatesBasisPoints,
    decreasingMeter: 10_000,
  },
};
