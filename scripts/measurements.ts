// Prints what play has measured: `npm run measurements`. It changes nothing. With `.env.live` it reads
// the live database, and otherwise the one `npm run dev` uses.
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
