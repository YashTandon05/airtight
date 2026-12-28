// Prints what play has measured: `npm run measurements`. It changes nothing. With `.env.live` it reads
// the live database, and otherwise the one `npm run dev` uses.
import { measurements } from "../src/server/measurements.ts";
import { fail, finish } from "./command.ts";
import { measurementSummary } from "./measurement-summary.ts";

try {
  finish(measurementSummary(await measurements()));
} catch (error) {
  fail(error);
}
