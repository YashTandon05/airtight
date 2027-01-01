# 07: Report a disputed verdict

**What to build:** Retain one reported reading for review. Leave issued scores and other tries alone.

**Blocked by:** 03 Submit and resume a first try

**Status:** done

## Acceptance criteria

- [x] An explicit “I disagree” submission preserves only that rule and the relevant judgment context for review. Opening or canceling the form retains nothing for review.
- [x] Verify a reviewer can distinguish an unconfirmed disagreement from a confirmed judge error. Only reviewed evidence can inform future evaluation. An issued 9/10 stays 9/10.
- [x] A report grants no permission to publish. Exclude other tries and unreported rules from retained review material. Exclude all private player wording from public examples.

**Decisions** · Q17, Q25, Q28 · ADR 5

## Comments

Implemented and reviewed on 2026-12-26.

- [Reporting tests](../../../app/api/tries/reporting.test.ts) check exactly what a report keeps and refuse any verdict the player hasn't seen. They report from a page left open past midnight and review a report after its whole day is deleted. A confirmed judge error leaves a 9/10 at 9/10, along with its shared result. A separate Postgres test sends a report while a cleanup is running.
- [Review tests](../../../src/reports/server.test.ts) check that nothing about the judge arrives before an answer and that later evaluation gets only reviewed reports.
- [Chrome tests](../../../tests/browser-sharing.test.ts) check that opening and canceling the form sends no request. They also cover a lost reply and a score that arrives behind the form. [Two more](../../../tests/review-page.test.ts) use the review page.
- Players who question the same verdict on the same wording share one report. Only a reviewer can delete it. A reviewer's first answer is blind, but they can change or clear it after seeing the judge's.
- The game and the review page can't have the embedded database open together. Saved rows would be lost without an error, so whichever starts second refuses.
- [Portfolio evidence](../../../docs/evidence.md#reporting-a-misread-rule) includes a [practice walkthrough](../../../docs/running.md#report-a-misread-rule). Deleting the day a report came from remains in ticket 10, whose Comments list what to keep and what to delete. Nobody has played with a live judge, so no real judge error has been reported yet.
