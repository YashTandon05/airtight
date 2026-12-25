# Run live play and evaluation through the same TypeScript judge

An evaluation is useful only if it exercises the behavior players encounter. Keep the Next.js game, server and judge tests in one TypeScript project with Postgres for shared state. A separate Python service would add another deployment and another interface to keep in sync before the project needs Python tooling.

The live path can reuse the first valid judgment. A fresh evaluation bypasses that lookup while using the same input preparation, model settings, response validation and scoring code. Both paths must respect the spending limits.
