import type { MeasuredDay, measurements } from "../src/server/measurements.ts";
import type { Cost } from "../src/server/spending.ts";
import { dollars, percentiles } from "./format.ts";

type Count = { [Key in keyof MeasuredDay]: MeasuredDay[Key] extends number ? Key : never }[keyof MeasuredDay];
const plural = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;
const spending = ({ charged, unconfirmed, held }: Omit<Cost, "calls">) =>
  `${dollars(charged)} settled${unconfirmed ? ` and up to ${dollars(held)} for ${plural(unconfirmed, "unconfirmed call")}` : ""}`;

/** Never adds a rehearsal to a day with real players, one judge to another or a final day to one that can still change. */
export function measurementSummary({ days, unmeasured }: Awaited<ReturnType<typeof measurements>>) {
  const groups = Map.groupBy(days, ({ rehearsal, judge_version, open }) => JSON.stringify([rehearsal, judge_version, open]));
  const playersFirst = [...groups.values()].sort(([a], [b]) => Number(a.rehearsal) - Number(b.rehearsal));
  const rest = unmeasured.map(({ day, ...cost }) => `Play on ${day} wasn't measured. The ledger has ${spending(cost)}.`);
  return [...playersFirst.map(describe), ...(rest.length ? [rest.join("\n")] : [])].join("\n\n") || "Nothing has been measured yet.";
}

function describe(days: MeasuredDay[]) {
  const [{ day, rehearsal, judge_version, open }] = days;
  const total = (count: Count) => days.reduce((sum, day) => sum + day[count], 0);
  const cost = (part: keyof Cost) => days.reduce((sum, day) => sum + day.cost[part], 0);

  const dates = days.length === 1 ? `on ${day}` : `from ${day} to ${days.at(-1)!.day} (${days.length} days)`;
  const heading = `${rehearsal ? "Rehearsal" : "Real players"} ${dates}, judged by ${judge_version}${open ? ". The counts can still change." : ""}`;
  const turnedAway = total("turned_away");
  if (!total("submissions")) {
    return `${heading}\n  Nobody submitted a rule.${turnedAway ? ` ${plural(turnedAway, "guest")} found the budget spent.` : ""}`;
  }

  const [players, finishes, tries] = [total("players"), total("finishes"), total("tries")];
  const [fresh, waited, retried] = [total("fresh_tries"), total("waited_tries"), total("retried_tries")];
  const reused = tries - fresh - waited - retried;
  const feedback = ([["fresh", fresh], ["waited", waited], ["reused", reused], ["retried", retried]] as const)
    .filter(([, tries]) => tries)
    .map(([kind, tries]) => {
      const times = days.flatMap((day) => day[`${kind}_feedback_ms`]);
      const timed = `${times.length} of ${tries} timed`;
      return `${kind.padEnd(8)} ${times.length ? `${percentiles(times)} (${timed})` : timed}`;
    });

  const [calls, charged, held] = [cost("calls"), cost("charged"), cost("held")];
  const [judgments, unused] = [total("judgments"), total("unused_readings")];
  const recorded = `${plural(judgments, "judgment")} and ${plural(unused, "reading")} that gave none`;
  const perGame = held ? `${dollars(charged / finishes)} to ${dollars((charged + held) / finishes)}` : dollars(charged / finishes);
  const paid: [string, string][] = judge_version.startsWith("fixed-") ? [["Paid calls", "0. Fixed readings are free."]] : [
    // A server that stops partway through a reading has paid for it but can't record what became of it.
    ["Paid calls", `${calls}, ${calls === judgments + unused ? "for" : "but the game recorded"} ${recorded}`],
    ["Cost", spending({ charged, unconfirmed: cost("unconfirmed"), held })],
    ["Per finished game", finishes ? perGame : "unknown until someone finishes"],
  ];

  const rows: [string, ...string[]][] = [
    ["Players", `${players}, counting each guest once a day. ${total("returning_players")} had scored on an earlier day.`],
    ["Revisions", `${total("revisions")}, by ${total("players_who_revised")} of the ${plural(total("players_with_a_miss"), "player")} with a miss`],
    ["Finishes", `${finishes} of ${plural(players, "player")}, ${total("perfect_scores")} with a perfect score`],
    ["Shared results", `${plural(total("links"), "link")} created, ${total("copied_links")} copied`],
    ["Resulting games", `${total("resulting_games")}, from ${plural(total("arrivals"), "guest")} who opened a link before playing`],
    ["Submissions", `${total("submissions")}, of which ${tries} scored`],
    ["Failed submissions", `${total("failed_submissions")}. A retry may have scored.`],
    [
      "Cap refusals",
      `${plural(total("budget_refusals"), "submission")} for the budget, ${total("network_refusals")} for the network limit`,
      `${plural(turnedAway, "other guest")} found the budget spent`,
    ],
    ["Tries", `${tries}. ${fresh} had a fresh judgment, ${waited} waited for one being read, ${reused} reused one and ${retried} took a retry.`],
    ["Time to feedback", ...(feedback.length ? feedback : ["no score to time"])],
    ...paid,
  ];
  return [heading, ...rows.flatMap(([label, ...lines]) => lines.map((line, i) => `  ${(i ? "" : label).padEnd(18)} ${line}`))].join("\n");
}
