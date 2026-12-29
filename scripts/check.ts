// Runs every check CI runs: `npm run check`. Prints a line for each, and everything a failed one said.
import { spawn } from "node:child_process";

const failed: string[] = [];

async function run(command: string, env: Record<string, string> = {}) {
  const started = Date.now();
  const child = spawn(`npm run ${command}`, {
    shell: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NO_COLOR: "1", ...env },
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text) => void (output += text));
  const passed = await new Promise((resolve) => child.on("close", (code) => resolve(code === 0)));
  const seconds = Math.round((Date.now() - started) / 1000);
  const tests = output.match(/^ +Tests +(.+)$/m)?.[1] ?? "";
  console.log(`${passed ? "✓" : "✗"} npm run ${command} (${seconds}s) ${tests}`);
  if (passed) return;
  failed.push(command);
  console.log(output);
}

async function inOrder(...commands: string[]) {
  for (const command of commands) await run(command);
}

await inOrder("lint", "typecheck");
// Embedded Postgres uses every core, so its suite runs alone. Beside another, it took more than twice as long in CI.
await run("test", { TEST_DATABASE_URL: "" });
// On a real server requests collide, and two suites fit side by side. A third saved 14 seconds and made the Chrome tests 40% slower.
await Promise.all([
  inOrder("test:locks", "test:postgres"),
  inOrder(
    "build",
    "test:postgres -- --config vitest.build.config.ts", // Include live play in Chrome on a disposable schema.
    "test:postgres -- --sequence.shuffle.tests --sequence.seed=3", // Seed 3 runs the two cleanup tests in reverse order.
  ),
]);
console.log(failed.length ? `Failed: ${failed.join(", ")}` : "Everything passed.");
process.exitCode = failed.length ? 1 : 0;
