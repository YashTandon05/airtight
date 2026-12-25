# Examples for the first playable build

These examples describe agreed behavior. They use invented situations and the [Airtight glossary](../GLOSSARY.md). They have not been run against a model.

## What a player learns

Every rule faces five cases that should be allowed and five that should be banned. Each match earns a point. While a player can revise, each example they see includes a reason. Unused space for one kind of miss cannot be filled with more examples of the other kind.

| Where the rule allows too much | Where it bans too much | Score | Most feedback the player can see while revising |
| ---: | ---: | ---: | --- |
| 5 | 0 | 5/10 | One action the rule let through |
| 0 | 5 | 5/10 | One action the rule blocked |
| 2 | 1 | 7/10 | One of each kind |
| 0 | 1 | 9/10 | The single action blocked by mistake |
| 0 | 0 | 10/10 | No misses |

Trying “Allow everything” followed by “Ban everything” exposes at most two of the ten cases through this feedback. The player still needs to reason about the rest.

If a player scores 5, 9 and 7 on three tries, their best score is 9/10. They cannot enter a fourth try.

## Finishing without an account

Progress belongs to the browser that played. Refreshing the page in that browser restores the current game. A different browser can start fresh. The separate limit on paid requests still applies.

| What the player does | What happens |
| --- | --- |
| Opens the game without a scored try | Cannot give up to reveal a friend's rule. |
| Scores 10 on the first try | Finishes with 10/10. |
| Scores 6 and then 8, with one try left | Can still revise. A friend's shared rule stays hidden. |
| Scores 6, asks to give up and cancels | Keeps two tries. No new cases or shared wording appear. |
| Scores 6 and then 8, then confirms giving up | Finishes with 8/10. The unused try is gone. |
| Scores 6, 8 and 7 | Finishes with 8/10. |

Every way of finishing reveals all ten cases and how the player's best rule did. A verified 10/10 example stays behind an optional reveal. The friend's actual wording is a separate choice made by the sender.

## Playing through the public link

Anyone with the pilot link can play without entering an invitation code. Before the first submission, the page tells the player that an external AI service will read their rule.

| Situation | Expected result |
| --- | --- |
| The judge provides nine verdicts for ten cases and no complete score is available | No try is spent. The incomplete result is never used as a judgment. |
| A request times out before a score is recorded | All previous scores and remaining tries stay intact. A provider charge can still count toward the budget. |
| A player scores 8/10, then the next paid call would exceed the cap | Keep 8/10 and the two unspent tries. The player can confirm giving up to finish with 8/10. |
| The player explores a perfect demo example instead | The live best score is still 8/10. The demo neither finishes the live game nor unlocks a friend's rule. |
| A new player sees the demo before earning a score | No live result exists to share or surrender. |

## Reading a rule

### A missing fact

Rule under test — *Only students with reservations may sit.*

| Case | Verdict | Reason |
| --- | --- | --- |
| A student sits with a reservation. | Allowed | The student meets the condition. |
| A student sits. | Allowed | Nothing establishes that the student lacks a reservation. |
| A student sits without a reservation. | Banned | The case explicitly establishes the missing reservation. |

These are interpretations of one rule. Without a puzzle goal and targets, they say nothing about how many points the rule earns.

### Explicit setup, permission and vague language

| Rule | Case | Expected verdict | Why |
| --- | --- | --- | --- |
| Label every lunch with its owner's name. Only the named person may take it. | Sam takes Jo's lunch. | Banned | The rule establishes that Jo's name appears on the lunch. Sam is someone else. |
| Ask before taking someone else's food. | Sam asks Jo, hears “no” and takes Jo's food. | Banned | In this context, asking means getting permission. Jo refused. |
| Share seats fairly. Leave after 30 minutes. | One student occupies four seats for ten minutes. | Allowed | “Fairly” supplies no specific limit on seats. Ten minutes is within the time limit. |
| Share seats fairly. Leave after 30 minutes. | One student stays for 40 minutes. | Banned | The explicit time limit still applies. |

### A confirmed mistake

The judge mistakenly permits Sam to take Jo's labeled lunch. The player shares a score of 9/10 and explicitly submits the case through “I disagree.” A reviewer confirms the error. The result remains 9/10. The reported example can help check an improved judge in a future game.

## Sharing a result

Alex scores 7, 9 and 9 and sends a result to Bea. The result shows all three scores in order, with 9 highlighted as the best. Alex can choose either 9-point rule to include, or share just the scores. The 7-point rule cannot be selected.

While the link is active, Bea must finish that day's game in the browser opening the link.

| Alex included the rule | Bea has finished | Bea sees the score | Bea can see the rule |
| --- | --- | --- | --- |
| No | No | Yes | No |
| No | Yes | Yes | No |
| Yes | No | Yes | No |
| Yes | Yes | Yes | Yes |

A link preview must also respect the reveal condition. If Alex shares only a score, finishing never unlocks Alex's wording.

## Daily reset and review

- **Late link.** Alex shares at 11:59 p.m. Pacific. Bea finishes before midnight and opens the link after midnight. Neither Alex's scores nor the rule are available through that link.
- **Returning puzzle.** The same puzzle appears again next week. The original link stays expired. Having finished an earlier appearance cannot unlock a new shared rule.
- **Separate permissions.** Alex shares one 9-point rule and reports a different try through “I disagree.” Only the reported example may enter the review collection. If Alex merely opens the report form and cancels, no example is kept for review.
- **Statistics.** After reset, a performance record can say how long judging took and how much it cost. It cannot retain the wording through a quoted phrase or a copied explanation.

## Keeping the daily puzzle available

- **No new puzzle.** Bring back one reviewed puzzle as today's game. Players still see a single daily puzzle.
- **Too little money for a new judgment.** A new visitor sees a clearly labeled demo and can explore examples already scored for today's puzzle. Exploring those examples requires no paid calls.
- **Both happen together.** The examples must belong to the returning puzzle. The visitor should never see a rule judged against a different day's cases.
