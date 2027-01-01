---
name: Airtight
description: A Sunday comic introduces a daily puzzle about writing a rule.
colors:
  paper: "light-dark(#edf7ff, #11243c)"
  field: "light-dark(#fffefa, #192f49)"
  ink: "light-dark(#112947, #f1f7ff)"
  quiet: "light-dark(#365573, #bfd4e8)"
  line: "light-dark(#9abbd3, #54718f)"
  tint: "light-dark(#d8efff, #214463)"
  focus: "light-dark(#195dac, #8acbff)"
  sun: "#ffda48"
  red: "#f55238"
  warning: "light-dark(#ad3020, #ffab98)"
  mark: "light-dark(#ffd5bd, #673740)"
  good: "light-dark(#066650, #78e2be)"
  navy: "#112947"
  sun-hover: "#ffca18"
  sun-active: "#ffb533"
typography:
  display:
    fontFamily: '"Nunito Variable", "Trebuchet MS", sans-serif'
    fontSize: "1.5625rem"
    fontWeight: 1000
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  headline:
    fontFamily: '"Nunito Variable", "Trebuchet MS", sans-serif'
    fontSize: "1.375rem"
    fontWeight: 1000
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  title:
    fontFamily: '"Nunito Variable", "Trebuchet MS", sans-serif'
    fontSize: "1.125rem"
    fontWeight: 1000
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  goal:
    fontFamily: '"Nunito Variable", "Trebuchet MS", sans-serif'
    fontSize: "1.375rem"
    fontWeight: 950
    lineHeight: 1.23
    letterSpacing: "-0.02em"
  action:
    fontFamily: '"Nunito Variable", "Trebuchet MS", sans-serif'
    fontSize: "1.125rem"
    fontWeight: 950
    lineHeight: 1.2
  body:
    fontFamily: '"DM Sans Variable", sans-serif'
    fontSize: "1rem"
    fontWeight: 450
    lineHeight: 1.45
  label:
    fontFamily: '"DM Sans Variable", sans-serif'
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.45
  count:
    fontFamily: '"DM Sans Variable", sans-serif'
    fontSize: "0.875rem"
    fontWeight: 520
    lineHeight: 1.45
rounded:
  form: "0.375rem"
  control: "0.75rem"
  panel: "0.875rem"
  begin: "1rem"
  bubble: "1.75rem"
spacing:
  forms: "0.375rem"
  actions: "0.75rem"
  panel: "1rem"
  gutter: "1.25rem"
  gutter-wide: "2.5rem"
components:
  masthead:
    textColor: "{colors.ink}"
  story-goal:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    typography: "{typography.goal}"
    rounded: "{rounded.bubble}"
    padding: "1.25rem 1rem"
  button-begin:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.navy}"
    rounded: "{rounded.begin}"
    padding: "0.625rem 0.875rem"
  button-primary:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.navy}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "0.625rem 0.875rem"
  button-primary-hover:
    backgroundColor: "{colors.sun-hover}"
  button-primary-active:
    backgroundColor: "{colors.sun-active}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "0.625rem 0.875rem"
  button-reveal:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0.625rem 0.875rem"
  banned-form:
    backgroundColor: "{colors.mark}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.form}"
    padding: "0.1rem 0.5rem"
  rule-field:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
  best-score:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.navy}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel}"
  demo-example:
    textColor: "{colors.ink}"
    padding: "0.875rem 0.25rem"
---

# Design System: Airtight

## Overview

**Creative North Star** — The Sunday comic

Airtight opens with one familiar scene. A yellow umbrella hangs in the rain outside a café. A speech bubble below the drawing gives the player a problem to solve.

Each day can change the subject. Keep the full lettering, rounded ink strokes and paper background. When writing begins, give the space to the setting, the goal, every banned form and the player’s own words.

**Key characteristics**

- One illustrated setting per puzzle.
- A speech bubble in the same color as the writing surface.
- Yellow actions, remaining tries and best scores.

## Colors

Powder blue paper and deep ink frame the warm colors in the drawing. The paired values in [globals.css](app/globals.css) follow the browser’s light or dark scheme.

- **Primary.** Sun fills the main action and darkens on hover and press. Navy keeps the outline and text legible.
- **Secondary.** Red dots the two i’s. Mark highlights banned forms. Warning identifies a miss or a word to replace. Good identifies matches and confirmations.
- **Neutral.** Paper surrounds the page. Field holds text, rules and results. Quiet softens reasons and counts. Line separates rows. Tint marks notices and selections. Focus outlines the active control.

**The Yellow Rule.** Pair yellow with fixed navy in both themes. The scene can pick up that yellow in its focal object. Keep the speech bubble on field.

## Typography

Nunito Variable gives the headings and scores their rounded ends. Use weight 1000 for headings, 950 for the bubble and primary actions. DM Sans Variable carries body text, labels and typed rules. Use tabular numbers for counts and scores.

At 56rem the story title grows to 2.125rem, the puzzle title to 2rem, and section headings and the bubble to 1.625rem. Body text grows to 1.0625rem, matching the editor.

## Layout

Center the opening story in 34rem. Keep the number and date between the wordmark and the puzzle title. There they cost a phone almost no height, so Write a rule stays on the first screen of a 320 × 568 phone. Let the scene reach through the gutters until 36.5rem, then frame it. Keep How to play, Read the setting and Demo folded on entry.

Below 56rem, stack the setting, goal and wrapping list of forms above the editor and omit the scene during play. The page caps at 40rem. Stack sharing controls through 29rem and all action rows through 22rem, where gutters shrink to 1rem.

At 56rem, expand the page to 72rem. Split play into 0.96fr for the puzzle and 1.04fr for writing or results, separated by 7%. Keep the puzzle 1.5rem from the top while scrolling when the viewport is at least 44rem tall.

## Elevation & Depth

Keep surfaces flat. Separate rows with thin lines and group feedback on field. Only the confirmation dialog dims the page. A short underline marks banned text inside the editor.

## Shapes

Give the bubble a tail pointing into the scene. Repeat the 2px ink outline on the editor and primary actions. Use smaller corners for individual forms and circles for tries. Draw icons as SVG with rounded strokes.

## Components

- **Masthead and scene.** Reuse the [lettering](app/masthead.tsx) with both red dots. [Select the scene](app/art/illustration.ts) by the puzzle’s public ID. Use the sealed envelope when no subject matches.
- **Dateline.** “Airtight #1 · January 1, 2027” sits above the puzzle title in every view, in quiet label type. The share message opens with the same words.
- **Story.** Begin each new Pacific day with the picture and goal. Write a rule opens the editor and shows the setting above the goal. Resume a pending or scored game directly.
- **Actions.** The pencil button is the largest action. Submit and share use the smaller yellow button. Pending or unavailable actions fade to pale yellow. Cancel has an ink outline. Reveal uses field. Give keyboard focus a 3px ring with a 3px gap.
- **Editor.** Pair three circles with the remaining count. Keep both counters inside the field, the correction beneath it and the judging notice above Submit rule. Highlight the exact banned form in place. Keep the rule in the field after it scores. Submit rule stays off until the words change, and the line beneath the field says so.
- **Feedback.** Open the latest try with its score, wording, misses and reasons. Empty a circle only when a try scores. Allow 180ms for the fill and 240ms for the score to settle. Skip both effects with reduced motion.
- **Results.** Mark every tied best score. Show who can see the rule and when the link expires beside the sharing choice. Default to Scores only. Show the whole message before it’s copied, and say that it was copied right below the button.
- **Demo.** Keep the selected example tinted and bold. Show its labeled score and reasons directly below it. Picking it again closes it.
- **Preview image.** A shared link shows the opening screen turned sideways, always with the public café scene. Keep the lettering and the bubble readable at 400px wide. [Its source](app/art/preview.html) says how to draw [the image](app/opengraph-image.png) again.
- **Icons.** Browser tabs use [the A with a pencil](app/icon.svg). Google and iPhone home screens need a PNG, so [theirs](app/apple-icon.png) is the same drawing, 148px wide on a 180px square of paper.
- **Questions.** Open each one at its heading. For the first 0.4 seconds its buttons ignore taps, because one of them can appear under a finger that taps twice.

## Do's and Don'ts

### Do:

- **Do** keep the entire Airtight wordmark visible beside How to play.
- **Do** use a 390 × 164 SVG with rounded strokes and alt text drawn from the public setting.
- **Do** pair color with words such as Best, Miss and Demo score.

### Don't:

- **Don't** illustrate sealed cases, player wording or a solution.
- **Don't** tuck the setting, banned forms or counters inside a disclosure while the player writes.
- **Don't** spend a try in the demo or show an included rule to a friend before they finish.
