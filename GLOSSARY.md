# Airtight

A player writes a rule for a situation. The interesting cases are the ones where the rule permits something the player hoped to prevent, or prevents something the player wanted to allow.

## Language

### Playing

**Puzzle**:
The challenge of writing a rule to achieve a goal in a particular setting.
_Avoid_: Level, prompt

**Daily puzzle**:
The single puzzle available to play on a given day.
_Avoid_: Daily level, daily pack

**Goal**:
The outcome the puzzle asks the player to achieve.
_Avoid_: Rule, solution

**Rule**:
The player's exact wording of what people in the setting may or may not do.
_Avoid_: Prompt, policy

**Loophole**:
A way to obey a rule while doing something the goal was meant to prevent.
_Avoid_: Bug, cheat

### Judging

**Case**:
One concrete situation in which a rule can be applied.
_Avoid_: Edge case, scenario

**Sealed cases**:
The set of cases chosen before play that count toward a puzzle's score.
_Avoid_: Test suite, examples

**Judge**:
The reader who applies a rule to a case in the everyday sense of its words.
_Avoid_: Referee, scorer

**Target**:
What the goal calls for in a case, either allowed or banned.
_Avoid_: Verdict, correct verdict

**Verdict**:
What the judge says a particular rule allows or bans in a case.
_Avoid_: Target, score

**Reference verdict**:
A human reading of the same rule and case, used to check the judge's interpretation.
_Avoid_: Target, answer key

**Miss**:
A sealed case where the verdict differs from the target. A rule can allow too much or ban too much.
_Avoid_: Judge error

**Perfect score**:
A result in which the rule matches the target for every sealed case. The rule may still have loopholes in other situations.
_Avoid_: Proof, guarantee
