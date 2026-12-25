# Local Markdown issues

Use `.scratch/<feature>/` for each feature. The first build uses
`.scratch/first-build/` and the existing specification in `docs/first-build.md`.
For new specs, use `spec.md` in the feature directory.

Publish one approved ticket per `issues/NN-slug.md`, starting at 01 with
blockers first. Include What to build, Blocked by, Status and a checklist
of testable acceptance criteria. Find tickets by feature and number or path.
Append discussion under Comments. Use the labels in `triage-labels.md`.
Set Status to `done` when the work reaches `main`. A ticket can start when
all its blockers are `done`.
