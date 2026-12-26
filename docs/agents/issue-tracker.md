# Local Markdown issues

Use `.scratch/<feature>/` for each feature. The first build uses
`.scratch/first-build/` and the existing specification in `docs/first-build.md`.
For new specs, use `spec.md` in the feature directory.

Publish one approved ticket per `issues/NN-slug.md`, starting at 01 with
blockers first. Include What to build, Blocked by, Status and a checklist
of testable acceptance criteria. Find tickets by feature and number or path.
Append discussion under Comments. When your work changes how a later ticket
has to be built, say so in that ticket's Comments. Use the labels in
`triage-labels.md`. Set Status to `done` in the branch's last commit, after
the review's fixes, so merging makes it true. A ticket can start when all its
blockers are `done` on `main`.
