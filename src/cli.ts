import { largeFleetScenario, meterRegressionScenario } from "./scenarios.ts";
import { runFleetSimulation } from "./simulation.ts";

const [name = "large-fleet", ...extra] = process.argv.slice(2);
const scenarios = new Map([
  ["large-fleet", largeFleetScenario],
  ["meter-regression", meterRegressionScenario],
]);

const scenario = scenarios.get(name);
if (!scenario || extra.length > 0) {
  console.error("Usage: npm run simulate -- [large-fleet|meter-regression]");
  process.exitCode = 2;
} else {
  const result = runFleetSimulation(scenario);
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.decision === "PASSED" ? 0 : 1;
}
