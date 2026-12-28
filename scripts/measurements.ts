// Prints what play has measured: `npm run measurements`. It reads the same database as `npm run dev` and changes nothing.
import { measurements } from "../src/server/measurements.ts";
import { measurementSummary } from "./measurement-summary.ts";

try {
  const summary = measurementSummary(await measurements());
  // An idle database connection would keep the program open for ten more seconds.
  process.stdout.write(`${summary}\n`, () => process.exit());
} catch (error) {
  const { message, code } = error as NodeJS.ErrnoException;
  console.error(message || code);
  process.exit(1);
}
