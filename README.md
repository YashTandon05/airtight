# Airtight

[![Check](https://github.com/YashTandon05/airtight/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/YashTandon05/airtight/actions/workflows/check.yml)

**Write one rule. See where it breaks.**

The office fridge is full of other people's lunches. You write *Only eat what you brought.* It protects your sandwich. It also means nobody can touch the birthday cake you brought for the team. How would you fix it in 15 words?

Airtight is a daily puzzle game about finding gaps like that one. You write a rule in 15 words or fewer, without using the day's banned words, and an AI judge applies it to ten hidden cases. You see your score, one case that slipped through and one you blocked by mistake. You get three tries, and then you can challenge a friend.

<p>
  <a href="docs/images/umbrellas-first-try.png"><img width="49%" align="top" src="docs/images/umbrellas-first-try.png" alt="Try 1 scores 7/10. Mia can keep an umbrella and Ana cannot help a friend."></a>
  <a href="docs/images/umbrellas-revision.png"><img width="49%" align="top" src="docs/images/umbrellas-revision.png" alt="Try 2 scores 9/10. The deadline closes Mia's loophole, but Ana still needs two umbrellas."></a>
</p>

*The first rule scores 7/10, because Mia can keep a café umbrella for good. Changing its second sentence to "Bring it back by the next evening" makes it 9/10.*

The game is simple. Trusting the judge is the hard part. Two friends who write the same rule have to get the same score, and a person reading the rule should agree with it. A public game also has to stay cheap and hold up when people try to trick the model. Most of the engineering here is about that.

## At a glance

<table>
  <tr><th align="left">Accuracy</th><td>The judge matched two human readers on all 300 development verdicts. <a href="#whats-still-open">An unseen test</a> comes next.</td></tr>
  <tr><th align="left">Cost</th><td>About $0.002 to judge a new rule, and nothing when someone has already tried those words that day</td></tr>
  <tr><th align="left">Speed</th><td>3.5 to 5.2 seconds for most new rules on the live site, and about 0.3 seconds for repeated ones</td></tr>
  <tr><th align="left">Spending</th><td>Capped in code at $20 for the whole project. By launch day, January 1, 2027, it had used $0.28.</td></tr>
  <tr><th align="left">Tests</th><td>More than 450, including full games in Chrome. They need no API key and cost nothing.</td></tr>
  <tr><th align="left">Stack</th><td>TypeScript, Next.js, React, Postgres, OpenAI Responses API, Zod, Vitest, Playwright, Vercel, Neon</td></tr>
</table>

## How a try works

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 420, "rankSpacing": 32}}}%%
flowchart TD
    rule["Player writes a rule"] --> checks["Check its length, the banned words and attempts to steer the judge"]
    checks --> seen{{"Has anyone tried these words today?"}}
    seen -- "No" --> reserve["Reserve the most this call could cost"]
    reserve --> judge(["GPT-6.1 Terra reads the rule against ten cases.<br/>It never sees the goal or the answers."])
    judge --> valid{{"Are there ten valid verdicts?"}}
    valid -- "Yes, so save them" --> score["Compare the verdicts with the answers"]
    valid -- "No" --> again["No score, and no try is used"]
    seen -- "Yes, for free" --> score
    score --> result["Show the score and up to two mistakes"]
```

One step uses AI. The code around it decides what the model sees, what it can cost and whether its answer is good enough to count.

## The AI engineering, in ten parts

### 1. Evaluation: a blind human test picked the model

Two people each read ten rules against ten cases and recorded 100 verdicts before seeing any model's answers. Every model then read each rule three times with the same instructions.

| Model | Verdicts matching both readers | Wins it gave away | Wins it denied | Cost of 30 readings |
| --- | ---: | ---: | ---: | ---: |
| **GPT-6.1 Terra (chosen)** | **300 of 300** | **0** | **0** | **$0.061** |
| GPT-6.2 Sol | 300 of 300 | 0 | 0 | $0.133 |
| GPT-6 Luna, high reasoning | 289 of 300 | 2 | 0 | $0.012 |
| GPT-6 Luna, low reasoning | 269 of 300 | 2 | 3 | $0.008 |

Luna looked good at 96%, until I checked what its mistakes did to the game. It gave away two perfect scores that nobody had earned. Terra made no mistakes and cost 55% less than Sol. All 120 readings together cost 21 cents.

One reader revised nine answers after a note about the judging rules, still before seeing a model's. After that the two agreed on all 100.

[Full comparison](docs/model-comparison.md)

### 2. LLM as a judge: the model reads and code keeps score

The judge gets the setting, the rule and ten situations, and answers allowed or banned for each one. It never sees the goal or the right answers, so it can't be generous because it guessed what the player meant. Plain TypeScript compares its verdicts with the answers and awards the points.

That split also lets me test the judge apart from the game. Two readings of the same rule can both score 8/10 and still disagree on four cases. So the evaluation compares every verdict, checks that repeated readings match and checks that rewording a rule doesn't change the result.

[Judge](src/server/judge.ts) · [Scorer](src/game/score.ts) · [Why the answers stay hidden](docs/adr/0003-separate-judging-and-scoring.md) · [How the judge is measured](docs/judge-checks.md)

### 3. Evaluation matches production: both run the same judge

Live play and the evaluation share the same instructions, model settings, answer checks and scorer. The evaluation only skips saved results and pays from its own budget. Each day is locked to one judge version, so changing models never affects a game that's already open. Comparison runs also save a fingerprint of the instructions and the scorer, so I know exactly what a result belongs to.

[Evaluator](src/readings/evaluate.ts) · [Why they share code](docs/adr/0006-shared-judge.md)

### 4. Cost control: a $20 cap that holds when requests race

Before each paid call, the server works out the most it could cost and reserves that amount in a Postgres ledger. If two 2¢ requests arrive with 3¢ left, one goes through and the other never reaches OpenAI. If a call times out and the bill is unknown, the whole reservation stays. The same lock limits how many new rules one network can have judged per minute and per day, so one visitor can't drain the budget.

[Spending guard](src/server/spending.ts) · [What its tests show](docs/evidence.md#holding-the-20-cap)

### 5. Caching: one paid reading for everyone with the same words

The first valid reading of a rule is saved and reused for the rest of the day, so friends who write the same words get the same result. If they submit at the same moment, one paid call serves them all. If a reply gets lost, retrying recovers the score without using a try or paying again.

[How a try is saved](docs/evidence.md#saving-a-try) · [Why saved readings never count as evidence about the judge](docs/adr/0004-reuse-live-judgments.md)

### 6. Guardrails: layers against prompt injection and leaks

- Code refuses direct attempts to steer the judge before anything is paid for.
- Whatever gets past that filter is sent as data, to a model with no tools and no answer key.
- The reply has to be exactly ten verdicts in a strict format. Extra fields, links, markup and long explanations are rejected.
- If an explanation the player would see quotes another hidden case, even eight words in a row, the whole reading is thrown away.

Clever wording could still sway a verdict. It can't reveal the answers, because the model never has them.

[Input filter](src/game/rule.ts) · [Reply checks](src/server/openai.ts) · [Tests against the live route](app/api/tries/live.test.ts)

### 7. Reliability: AI failures rehearsed for free

Tests swap OpenAI for a stand-in, and some of them play whole games against the production build in Chrome. Together they cover incomplete answers, timeouts, an outage, an empty budget and midnight passing while a score is on its way. A failed reading never costs the player a try. CI also takes 20 concurrency safeguards out of the code, one at a time, and fails unless a test notices.

[What happens when judging fails](docs/evidence.md#when-judging-fails) · [Removing each safeguard](scripts/test-locks.ts)

### 8. Synthetic data: AI-written puzzles that pass four checks

An agent wrote four of the five puzzles. Each one then had to get through the same steps.

1. Its ten cases were sealed with a hash in Git before anyone wrote a rule for them, so a later change would show.
2. A second agent judged the cases without the answers. It agreed with all 40.
3. A person played it without seeing the answers, then approved it.
4. The live judge had to give the puzzle's winning rule 10/10. It did in all nine readings.

[Seals](puzzles/seals.json) · [Results](docs/evidence.md#rotating-puzzles)

### 9. Human in the loop: players can dispute the AI

Each verdict a player sees has an **I disagree** button. A reviewer answers before the page shows what the judge said, so the model can't sway them. Only reviewed reports can feed later evaluations, and scores already given don't change. A report doesn't say who sent it, and Airtight deletes everything else players write after the day ends.

[How reporting works](docs/evidence.md#reporting-a-misread-rule) · [Why sharing a rule isn't permission to keep it](docs/adr/0005-sharing-and-review.md)

### 10. Agentic development: coding agents run like a small team

I built Airtight with coding agents, and I settled 40 product decisions before the first line of code. The agents worked from those decisions, a shared glossary and tickets with testable acceptance criteria, each in its own Git worktree. Larger tickets got two separate reviews, one against the coding standards and one against the ticket. Those reviews caught that an explanation from the judge could give away a hidden case.

On launch day, four testing agents played on imitation phones, in four browsers and through network failures. Each bug was reproduced on the live version before it was fixed. It took just over a week to get from the first commit to real players.

[Decisions](docs/decisions.md) · [Agent instructions](AGENTS.md) · [Tickets and reviews](.scratch/first-build/issues) · [Bugs the testers found](docs/evidence.md#phones-and-browsers)

## What's still open

- **The judge's unseen test.** All 300 verdicts above come from ten rules on one puzzle that I used during development. The next test has 40 new rules and 400 human verdicts. I set the pass mark at 388 before collecting any of them, and the game stays unlisted until the judge reaches it. [The plan](docs/judge-checks.md#wider-beta)
- **A known mistake.** While reading a rule for a newer puzzle, the judge banned an action over a fact the case never mentioned. [Its instructions forbid that](docs/adr/0002-missing-facts.md), and it isn't fixed yet.
- **Real players.** They've had the link since January 1, 2027. There isn't enough play to report yet.

## Try it

You need Node 22.18 or newer. You don't need an account or an API key.

```sh
git clone https://github.com/YashTandon05/airtight.git
cd airtight
npm install
npm run dev
```

Open http://localhost:3000 for a practice puzzle about café umbrellas. It scores a set of example rules from saved readings, so nothing is sent to OpenAI. To see how the judge is measured, run `npm run check:judge`. That's free too.

The live game's address is unlisted for now. If you'd like to play, [ask me for the link](https://yashtandon.dev).

## Find your way around

| For | Read |
| --- | --- |
| Running, testing and hosting the game | [The manual](docs/running.md) |
| How each part was checked | [Evidence](docs/evidence.md) and the [release checklist](docs/portfolio.md) |
| Why it works this way | [All 40 decisions](docs/decisions.md), the [architecture decisions](docs/adr) and the [specification](docs/first-build.md) |
| Scoring, feedback and sharing by example | [Play examples](docs/play-examples.md) and [why a 4/10 rule can be judged perfectly](docs/library-example.md) |
| What the words mean | [Glossary](GLOSSARY.md) |
