# 01 Protect paid play before sharing the link

**What to build**

Check and harden the public path from a submission to OpenAI. Keep the unlisted
pilot playable without an account. Check inexpensive domain options separately.

**Blocked by** None

**Status** done

## Acceptance criteria

- [x] Bound bursts, concurrent calls and repeated attempts across browsers and
      networks. Enforce limits with the shared ledger before spending. Keep the
      cumulative $15 play and $5 testing allowances.
- [x] Protect the network limit against visitor-controlled addresses on the
      deployed host. Keep addresses out of storage.
- [x] Reject obvious attempts to direct the judge. Treat remaining player text
      as data, keep the goal and targets private, and check replies before reuse.
- [x] Prove denials, recovery, failures and reuse through the submission route,
      spending guard and simulated OpenAI transport. Spend no real credits.
- [x] Document the limits, safeguards and remaining operational steps.

## Comments

See Q5, Q19, Q27, Q37 and ADRs 3, 4 and 6. This is a follow-up to first-build
tickets 08, 09, 13 and 15. Keep the pilot address out of the repository.

The [limits](../../../docs/running.md#the-20-cap) sit inside the ledger transaction.
The [rehearsal](../../../docs/evidence.md#when-judging-fails) exercises bursts,
failures and retries. Direct instructions to the judge are screened on both
sides of the submission route. New wording can still influence the judge.

The local check passed with 344 embedded tests, 383 tests in each of two
Postgres runs and 122 production browser and build checks. The lock checks,
type check and lint passed too. All model replies were simulated.

## Standards

The review found two issues and one reporting concern. Play and evaluation
now reject the same hidden quotations. A reservation that stalls too long
rolls back before a paid reading can start. The report groups sitewide and
network limits under request limits.

## Spec

The review found three issues. The rolling minute now spans Pacific midnight,
the editor recognizes more direct instructions and the report uses the
broader label above. Each change has a regression check.
