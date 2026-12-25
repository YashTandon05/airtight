# 04: Revise, finish and reveal

**What to build:** Play up to three scored tries, finish early if desired and inspect the best rule on all ten cases.

**Blocked by:** 03 Submit and resume a first try

**Status:** ready-for-agent

## Acceptance criteria

- [ ] While revising, explain no more than one miss in each direction. Trying rules that allow everything and ban everything exposes at most two cases across those two tries.
- [ ] Finish immediately on 10/10 or after the third score. A sequence of 5, 9, 7 finishes at 9/10. The server rejects further submissions after finishing.
- [ ] Require a scored try and explicit confirmation to give up. Cancel after 6/10 and retain two tries with nothing revealed. Confirm after scores of 6 and 8 and finish at 8/10.
- [ ] Every finish shows all ten cases for a best rule. Reveal a separately verified 10/10 example only on request. A later loophole leaves the result intact.

**Decisions** · Q3, Q7, Q18, Q20–21 · ADR 1
