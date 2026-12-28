// Takes out each lock in turn and checks that its test fails: `npm run test:locks`.
import { globSync, readFileSync } from "node:fs";
import { startVitest } from "vitest/node";

type Change = { file: string; from: string; to: string };
type Lock = Change & { test: string };

// A lock keeps two requests apart. The script finds locking SQL that isn't listed here. Anything else that
// does the job, such as the order of two writes, has to be added by hand. Every change stays in memory, so the file
// that keeps a second program out of the local database can't be here. Its test starts programs that read the disk.
const locks: Lock[] = [
  {
    file: "src/server/cleanup.ts",
    from: " for update skip locked",
    to: "",
    test: "a visit during cleanup skips the day already being counted",
  },
  {
    file: "src/reports/reports.ts",
    from: "           on conflict do nothing",
    to: "",
    test: "guests who question the same verdict on the same wording leave one report, even if it's already reviewed",
  },
  {
    file: "src/server/daily.ts",
    from: "values ($1, $2) on conflict do nothing",
    to: "values ($1, $2)",
    test: "the day's first visitors all get the same game",
  },
  {
    file: "src/server/daily.ts",
    from: "values ($1, $2, $3, $4) on conflict do nothing",
    to: "values ($1, $2, $3, $4)",
    test: "the day's first visitors all get the same game",
  },
  {
    file: "src/server/game.ts",
    from: "not pg_try_advisory_xact_lock(hashtext($1::uuid::text), hashtext($2::uuid::text))",
    to: "false",
    test: "a reload waits for an accepted submission even before its claim commits",
  },
  {
    file: "src/server/game.ts",
    from: 'await db.query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [game.id, lock]);',
    to: "",
    test: "two submissions and a surrender competing for the last try persist only one finish",
  },
  {
    file: "src/server/game.ts",
    from: "values ($1, $2, $3) on conflict (id) do nothing",
    to: "values ($1, $2, $3)",
    test: "a submission ID stays with its guest while the rule is being read",
  },
  {
    // A failed reading starts another paid call for each guest already waiting.
    file: "src/server/game.ts",
    from: "if (Date.now() < sharedClaimExpiresAt) return unscored;",
    to: "",
    test: "guests waiting on a failed reading do not each start another paid call",
  },
  {
    file: "src/server/judge.ts",
    from: "if (!other) return { sharedClaimExpiresAt: Infinity };",
    to: "if (!other) return {};",
    test: "a failed claim released during the judgment lookup cannot bill a waiter",
  },
  {
    // End the wait after committing the try, exposing a finish that has not reached its guest.
    file: "src/server/game.ts",
    from: "if (own.waiting_until) await stopWaiting(db, submissionId);",
    to: 'if (own.waiting_until) { await db.query("commit"); await db.query("begin"); await stopWaiting(db, submissionId); }',
    test: "a finish still waiting for a shared reading at midnight unlocks no reports",
  },
  {
    // Gives up the claim before the try is saved.
    file: "src/server/game.ts",
    from: "await readRule(game, outcome.unjudged, visitor.network);",
    to: "await readRule(game, outcome.unjudged, visitor.network).finally(() => transaction((db) => letGo(db, claim!)));",
    test: "a guest with one try left can't pay for two readings at once",
  },
  {
    // Commit the try first, leaving the finish visible while the claim waits to be released.
    file: "src/server/game.ts",
    from: "const outcome = await carryOut(game, visitor, action, claim);",
    to: "const outcome = await carryOut(game, visitor, action); if (claim) await transaction((db) => letGo(db, claim!));",
    test: "a finish waiting to release its claim at midnight unlocks no reports",
  },
  {
    file: "src/server/judge.ts",
    from: "on conflict do nothing returning id as claim",
    to: "returning id as claim",
    test: "guests who submit the same new rule together share one paid reading",
  },
  {
    // Claims the rule without its wording.
    file: "src/server/judge.ts",
    from: "[game.id, guest, rule, new Date(now + CALL_ENDS_WITHIN_MS)]",
    to: "[game.id, guest, crypto.randomUUID(), new Date(now + CALL_ENDS_WITHIN_MS)]",
    test: "guests who submit the same new rule together share one paid reading",
  },
  {
    // Claims the rule without its guest.
    file: "src/server/judge.ts",
    from: "[game.id, guest, rule, new Date(now + CALL_ENDS_WITHIN_MS)]",
    to: "[game.id, crypto.randomUUID(), rule, new Date(now + CALL_ENDS_WITHIN_MS)]",
    test: "a guest with one try left can't pay for two readings at once",
  },
  {
    file: "src/server/judge.ts",
    from: "on conflict (game_id, judge_version, rule) do nothing",
    to: "",
    test: "a rule stays claimed for as long as its reading can take, and a very late answer can't replace the next one",
  },
  {
    file: "src/server/measurements.ts",
    from: "values ($1, $2) on conflict do nothing",
    to: "values ($1, $2)",
    test: "everyone who finds the budget spent is counted once, whether by a refusal or by the page",
  },
  {
    // Reads each table as it is by then, so a cleanup can take the day away halfway through.
    file: "src/server/measurements.ts",
    from: "set transaction isolation level repeatable read, read only",
    to: "set transaction read only",
    test: "measurements read while the cleanup runs still count the day once",
  },
  {
    file: "src/server/spending.ts",
    from: "select 1 from ledger for update",
    to: "select 1 from ledger",
    test: "with 3¢ left, only one of two simultaneous 2¢ requests is sent",
  },
  {
    file: "src/server/spending.ts",
    from: "charged is null for update",
    to: "charged is null",
    test: "a call is settled once, even when two bills arrive together",
  },
];

const read = (file: string) => readFileSync(file, "utf8");
const files = globSync("{app,src}/**/*.{ts,tsx}").map((file) => file.replaceAll("\\", "/"));
const testFiles = files.filter((file) => file.includes(".test."));
const testFile = (test: string) => testFiles.find((file) => read(file).includes(`"${test}"`));
const tests = [...new Set(locks.map(({ test }) => test))];
const problems: string[] = [];

for (const { file, from } of locks) {
  if (read(file).split(from).length !== 2) problems.push(`${file} should have this lock exactly once: ${from}`);
}
for (const file of files.filter((file) => !testFiles.includes(file))) {
  const unlisted = locks.reduce((text, lock) => lock.file === file ? text.replace(lock.from, "") : text, read(file));
  for (const [line] of unlisted.matchAll(/.*(for update|for share|advisory|do nothing).*/gi)) {
    problems.push(`${file} has a lock that isn't listed: ${line.trim()}`);
  }
}
for (const test of tests) if (!testFile(test)) problems.push(`No test is called "${test}".`);

if (!problems.length) {
  // A test that fails anyway, or can't run, proves nothing about its lock.
  const errors = await run(tests);
  for (const test of tests) if (errors.get(test) !== "") problems.push(`"${test}" ${errors.get(test) ?? "didn't run"} with every lock in place.`);
}
if (!problems.length) {
  for (const { test, ...change } of locks) {
    const what = `${change.file}: ${change.from} → ${change.to || "nothing"}`;
    const error = (await run([test], change)).get(test);
    if (error) console.log(`✓ ${what}\n  "${test}" ${error}`);
    else problems.push(`${what}\n  "${test}" still passes. Fresh connections rarely collide, so open them first and repeat the race.`);
  }
}
for (const problem of problems) console.error(`✗ ${problem}`);
process.exitCode = problems.length ? 1 : 0;

/** Runs tests by name, with one change to the source. Says how each one failed, or "" if it passed. */
async function run(names: string[], change?: Change) {
  const errors = new Map<string, string>();
  const vitest = await startVitest("test", names.map((name) => testFile(name)!), {
    watch: false,
    testNamePattern: names.map((name) => name.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
    reporters: [{
      onTestCaseResult(test) {
        const { state, errors: [error] = [] } = test.result();
        if (names.includes(test.name)) errors.set(test.name, state === "passed" ? "" : `failed: ${error?.message.split("\n")[0]}`);
      },
    }],
  }, {
    plugins: [{
      name: "without-a-lock",
      enforce: "pre",
      transform: (code, id) => change && id.endsWith(change.file) ? code.replace(change.from, () => change.to) : undefined,
    }],
  });
  await vitest.close();
  return errors;
}
