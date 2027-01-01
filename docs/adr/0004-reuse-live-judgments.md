# Reuse live judgments and measure repeatability separately

Two friends who enter identical wording on the same daily puzzle should face the same judgment. Reuse the first valid judgment, even though this can preserve a mistake. Scores already issued stand, and verified mistakes inform improvements for future games.

## One judgment can count toward several tries

The player controls whether to submit a rule again. A deliberate second submission that receives a score uses a second try, even when no new model call is needed. Give each deliberate submission its own identifier and reuse that identifier when retrying delivery. This lets the server recover from a lost response without charging another try.

Since 2027-01-01 the page keeps a rule in the box after it scores, and **Submit rule** stays off until its words change. Otherwise a double tap could use a try on a score the player already has. The server still accepts a repeat, and a player can go back to an earlier rule.

## Consequence for evaluation

Repeatedly retrieving a result tells us nothing about whether the judge would independently reach it again. Test fresh readings separately, compare all ten verdicts by case and exclude reused judgments from repeatability measurements.
