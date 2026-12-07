# Noddo OCPP Fleet Simulator

A deterministic, offline simulator for EV charger fleet scenarios based on OCPP 1.6J profiles. It grew out of Noddo's internal testing tools and runs as a standalone TypeScript project.

Use it to compare assumptions about charger behavior before you have physical chargers available. A seeded scenario specifies the fleet size, the OCPP actions the charger profile declares, simulated failure rates, and the thresholds the model must meet.

## Quick start

Run these commands with Node.js 24 or newer. The simulator uses only Node.js built-ins.

```sh
git clone https://github.com/eliascalabrese/noddo-ocpp-simulator.git
cd noddo-ocpp-simulator
npm test
npm run --silent simulate
```

The default scenario models 2,000 stations and 4,000 connectors. It prints a JSON report and exits with status `0` when all thresholds pass. Run the deliberately failing example with `npm run --silent simulate -- meter-regression`. Its report highlights missing declared actions and backwards energy readings, and it exits with status `1`.

## Model a different fleet

Save this as `run-scenario.ts` in the repository root, then run `node run-scenario.ts`.

```ts
import { largeFleetScenario } from "./src/scenarios.ts";
import { runFleetSimulation } from "./src/simulation.ts";

const result = runFleetSimulation({
  ...largeFleetScenario,
  id: "pilot-fleet",
  name: "Fifty-station pilot",
  seed: 42,
  fleet: { ...largeFleetScenario.fleet, stationCount: 50 },
  injectedFaultRatesBasisPoints: {
    ...largeFleetScenario.injectedFaultRatesBasisPoints,
    connectionDrop: 250,
  },
});

console.log(result.decision, result.metrics);
```

Probabilities and rate thresholds use basis points. For example, `250` represents 2.5%. Delay thresholds are in milliseconds and energy readings are modeled in watt-hours. The same scenario and seed produce the same report.

## What the report measures

- Required actions missing from the charger's declared OCPP 1.6J profile.
- Simulated boot success, session completion, command rejection, and reconnect counts.
- Simulated 95th-percentile command acknowledgement time and backwards meter readings.

The model runs entirely in memory. Its pass or fail decision reflects the declared profile, generated behavior, and thresholds in the scenario. Wire-level interoperability and hardware certification are outside the scope of the model.

## License

[MIT](LICENSE)
