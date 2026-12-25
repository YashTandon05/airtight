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

| What the player does | What happens |
| --- | --- |
| Scores 10 on the first try | Finishes with 10/10. |
| Scores 6 and then 8, with one try left | Can still revise. A friend's shared rule stays hidden. |
| Scores 6 and then 8, then gives up | Finishes with 8/10. The unused try is gone. |
| Scores 6, 8 and 7 | Finishes with 8/10. |

In every finished example the friend must have included the rule for it to become visible. The case of giving up before any scored try remains open.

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

The judge mistakenly permits Sam to take Jo's labeled lunch. A reviewer confirms the error after the player has shared a score of 9/10. The result remains 9/10. The corrected reading becomes an example to check before using an improved judge in a future game.

## Sharing a result

Alex scores 9/10 and sends a result to Bea. Whether Bea has finished refers to the same puzzle Alex played.

| Alex included the rule | Bea has finished | Bea sees the score | Bea can see the rule |
| --- | --- | --- | --- |
| No | No | Yes | No |
| No | Yes | Yes | No |
| Yes | No | Yes | No |
| Yes | Yes | Yes | Yes |

A link preview must also respect the reveal condition. If Alex shares only a score, finishing never unlocks Alex's wording.

## Keeping the daily puzzle available

- **No new puzzle.** Bring back one reviewed puzzle as today's game. Players still see a single daily puzzle.
- **Too little money for a new judgment.** A new visitor sees a clearly labeled demo and can explore examples already scored for today's puzzle. Exploring those examples requires no paid calls.
- **Both happen together.** The examples must belong to the returning puzzle. The visitor should never see a rule judged against a different day's cases.
