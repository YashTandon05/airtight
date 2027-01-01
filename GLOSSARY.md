# Airtight

A player writes a rule for a situation. The interesting cases are the ones where the rule permits something the player hoped to prevent, or prevents something the player wanted to allow.

## Language

### Playing

**Puzzle**:
The challenge of writing a rule to achieve a goal in a particular setting.
_Avoid_: Level, prompt

**Daily puzzle**:
The single puzzle available to everyone between two consecutive midnights in Pacific time. A returning puzzle counts as a new day's game.
_Avoid_: Daily level, daily pack

**Daily number**:
The number of a day's game, such as #1 for January 1, 2027, when real players first had the link. Every Pacific day adds one, and a returning puzzle gets a new number.
_Avoid_: Puzzle ID, issue

**Rotation**:
The reviewed puzzles that take turns as the daily puzzle. A fresh puzzle goes first. With none left, the one that has rested longest comes back.
_Avoid_: Archive, queue

**Reviewed puzzle**:
A puzzle whose targets a person agrees with, after playing or judging it without seeing the answers.
_Avoid_: Sealed puzzle, finished puzzle

**Fresh puzzle**:
A puzzle in the rotation that hasn't been a daily puzzle yet.
_Avoid_: New puzzle, unused puzzle

**Daily reset**:
Midnight Pacific time, when everyone gets a new game and all links to the previous day's results expire.
_Avoid_: Rolling 24-hour window, local midnight

**Goal**:
The outcome the puzzle asks the player to achieve.
_Avoid_: Rule, solution

**Rule**:
The player's exact wording of what people in the setting may or may not do.
_Avoid_: Prompt, policy

**Banned word**:
A word or listed form the player cannot use in a rule for this puzzle.
_Avoid_: Banned action

**Submission**:
A player's decision to have a rule judged. A player can submit the same rule more than once.
_Avoid_: Judgment, try

**Try**:
One submission that received a score. A player gets up to three tries at the daily puzzle, even when two tries use the same rule.
_Avoid_: Round, life

**Revision**:
A try with different wording from the same player's previous try.
_Avoid_: Retry, repeat

**Finish**:
The point at which the player earns a perfect score, uses the third scored try or confirms they are giving up after at least one scored try.
_Avoid_: Pause, close the page

**Loophole**:
A way to obey a rule while doing something the goal was meant to prevent.
_Avoid_: Bug, cheat

### Judging

**Case**:
One concrete situation in which a rule can be applied.
_Avoid_: Edge case, scenario

**Sealed cases**:
The ten cases chosen before play that count toward a puzzle's score. Five have an allowed target and five have a banned target.
_Avoid_: Test suite, examples

**Judge**:
The reader who applies a rule to a case in the everyday sense of its words.
_Avoid_: Referee, scorer

**Setup**:
A procedure the rule explicitly puts in place before the action under review. For example, labeling every lunch with its owner's name tells us whose name appears on Jo's lunch.
_Avoid_: Assumed permission

**Target**:
What the goal calls for in a case, either allowed or banned.
_Avoid_: Verdict, correct verdict

**Verdict**:
What the judge says a particular rule allows or bans in a case.
_Avoid_: Target, score

**Judgment**:
The ten verdicts for a single rule on a puzzle. Multiple tries can share one judgment.
_Avoid_: Verdict, score

**Fresh judgment**:
A new reading of a rule, made for the try or test that asked for it. A try can instead reuse a saved judgment or wait for one that is already being read.
_Avoid_: New score, live judgment

**Reference verdict**:
A human reading of the same rule and case, used to check the judge's interpretation.
_Avoid_: Target, answer key

**Miss**:
A sealed case where the verdict differs from the target. A rule can allow too much or ban too much.
_Avoid_: Judge error

**Judge error**:
A verdict that misreads the player's rule under the agreed judging principles. A mistaken verdict can happen to match a target and earn a point.
_Avoid_: Miss, disagreement

**Disagreement**:
A player's explicit request to review a verdict they question. Review may confirm the original reading.
_Avoid_: Confirmed error

**Report**:
One verdict kept for review after a disagreement, with its rule, case and reason but not who sent it. Players who question the same verdict share one report.
_Avoid_: Disagreement, judge error

### Results

**Score**:
The number of sealed cases where a rule's verdict matches the target, out of ten.
_Avoid_: Judge accuracy

**Best score**:
The highest score the player has earned across their tries on the daily puzzle.
_Avoid_: Last score, average score

**Perfect score**:
A result in which the rule matches the target for every sealed case. The rule may still have loopholes in other situations.
_Avoid_: Proof, guarantee

**Shared result**:
A player's scores in order with the best score highlighted. The sender can include one rule that earned the best score for friends to see after they finish that day's puzzle.
_Avoid_: Public submission

**Share message**:
The text a player copies for friends. It has the daily number, the Pacific date, every score in order and the link to the shared result, but never a rule.
_Avoid_: Invitation, shared result

**Resulting game**:
A guest's game that starts from a friend's link. The guest opens a shared result before their first submission of the day and then scores.
_Avoid_: Invitation, referral

**Demo**:
A way to explore today's puzzle through example rules that already have scores. These examples leave a player's tries and best score unchanged.
_Avoid_: Practice game, live play

### Measuring

**Rehearsal**:
A run before anything real is at stake, such as play before real players have the link or a judge check with simulated replies. Its numbers are never added to real ones.
_Avoid_: Pilot, test data

**Visible feedback**:
The moment a try's score is on the player's page. The time to it starts when they press Submit rule and includes any retry or reload.
_Avoid_: Response time, judge latency
