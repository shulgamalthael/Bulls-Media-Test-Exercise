# AGENTS.md

Rules for anyone, human or AI, who changes this repository. For what the project is, see
[README.md](README.md); for how the agent works, see [docs/agent.md](docs/agent.md).

## The idea everything serves

ML understands the request. The agent verifies the facts. Business services provide authoritative
data. Safety rules constrain actions.

A customer's statement is a **claim**. Only a business record is a **fact**. Keep them as separate
types, and never let a claim justify an action.

## Principles

- **KISS.** Choose the simplest solution that works. No abstraction without a second use, no dependency
  that a few clear lines replace.
- **SOLID, applied modestly.** One reason to change per file. Depend on an abstract class only at a
  boundary that really has several implementations or needs a stand-in, as `AiProvider` and `MlClient` do.
- **DRY.** One source for each rule and number. Policy texts take their limits from the constants the
  code uses.
- **Honest.** No invented metrics, results or deployments. Say what is synthetic, simulated or untested.
- **Small changes.** Do not rewrite unrelated code. Read a file before replacing it.

## Stack

| Part | Technology |
| --- | --- |
| API | NestJS 11, TypeScript 5 (strict, CommonJS), Prisma 6, PostgreSQL 16, class-validator |
| ML | Python 3.13, scikit-learn (TF-IDF and logistic regression), FastAPI |
| Web app | Next.js 16, React 19, Tailwind 4 |
| Quality | Vitest, Playwright, pytest, ESLint 9, Prettier, ruff, mypy |
| Running | Docker Compose. Python needs no installation on the host |

Versions are pinned exactly. There is no Redis: one API instance can count rate limits in memory.

## Commands

```sh
npm run setup      # install dependencies
npm run up         # build and start everything
npm run check      # all lint, type, unit, API and build checks; run before every commit
npm run e2e        # browser tests of the running stack
npm run evaluate   # 89 cases through the running agent; run after changing its behaviour
```

One test file: `npx vitest run --project unit src/path/file.spec.ts` in `backend/`. API tests
(`--project e2e`) need `DATABASE_URL`; `npm run check` provides a throwaway database.

## Rules that must not be broken

1. **Decisions are made in code**, in `agent/lib/decide.ts`, from verified records. Neither the ML model
   nor the AI provider decides, adds facts or starts an action. The language model is used only for
   messages visitors write themselves (the sandbox), and the ML model replaces it when it fails.
2. **The AI provider never gets access** to the database, SQL, files, a shell or tools outside
   `ToolRegistry`.
3. **Every tool call goes through `ToolExecutor`**, which validates, limits, audits and, for HIGH risk,
   only files an approval request. If a call cannot be audited, its result is discarded.
4. **No tool takes a customer ID.** The scope comes from the signed-in customer.
5. **Every read of customer data takes a `CustomerScope`.** A foreign record must look the same as a
   missing one.
6. **Sandboxes never touch demo data.** Foreign keys include the workspace; keep it that way.
7. **A write is never retried.** After a timeout it may already have happened.
8. **No secrets or private data** in code, logs, traces, errors or the web app. Logs contain neither
   messages nor headers.
9. **Held-out messages are never used for tuning.** After studying them to improve something, move them
   to validation and write a new held-out set first.
10. **The system works without an API key**, and without the ML service at reduced capability.

## Backend patterns

- **Modules by domain** in `backend/src/modules/<name>/`: `*.module.ts`, `*.controller.ts`,
  `*.service.ts`, `dto/`, `lib/`, `types.ts`. Add only the ones needed. Shared technical code goes in
  `common/`.
- **Thin controllers.** They validate and delegate. Services load data. Rules are **pure functions in
  `lib/`**, with a `.spec.ts` beside them.
- **DTO classes only at the HTTP edge**, with validation and Swagger types. Unknown properties are
  rejected.
- **Configuration only through `common/config/env.ts`.** Do not read `process.env` elsewhere. Validation
  errors must not repeat the value.
- **Money** is `{ amountMinor, currency }`, in whole cents, never a decimal.
- **Time in business rules** comes from the workspace's `asOf`, never from `new Date()`.
- **External calls** have a timeout and a bounded number of attempts (`common/async/retry.ts`). The
  agent's limits are in `limits.ts`. Failures lower the status to `degraded`; they are never hidden.
- **Errors** pass through `AllExceptionsFilter`. Clients never see internal messages.
- **Types:** no `any`, no disabled lint rules, explicit return types, exhaustive `switch` statements.
- **Comments** explain why, not what.

## Frontend patterns

- Pages in `app/` hold the title and layout; logic is in `components/`, calls and types in `lib/`.
- All requests go through `lib/api.ts` to `/api`, which Next.js forwards. No keys, no business rules.
- Every page that loads data has a loading, an error and, where possible, an empty state. Use
  `useLoad`, `Loading` and `Failure`.
- Reuse `components/ui.tsx`. Status is never shown by colour alone.
- Pages must fit a 390 px wide screen and work with a keyboard. Wide tables scroll inside `Table`.
- Show only numbers that came from the API.

## ML patterns

- Text is normalised by the same function for training and prediction.
- Splits are made by group, so near-copies never cross from training to test data.
- Settings are chosen on development and validation data, never on test or held-out data.
- A changed model gets a new `MODEL_VERSION`, a new folder in `ml/models/` and newly computed metrics.
- The model ships in the image. Nothing is trained or downloaded at startup.
- Raw datasets are never committed.

## Recipes

**Add a tool**

1. Extend `AgentTool` in `agent/tools/`: name, risk level, and a pattern for each parameter.
2. If it changes anything, make it HIGH risk and implement `findObjection` with the business rules.
   The application does not start without it.
3. Call a domain service. Do not use Prisma in a tool.
4. List it in `agent.module.ts`, and call it from `next-calls.ts` and `decide.ts` where the rules need it.
5. Test success, refusal, invalid arguments and another customer's record.

**Add a scenario:** use `defineScenario` in `scenarios/fixtures/`. Derive the expectation from the
policies and records, not from what the agent answers today.

**Change the database:** edit `schema.prisma` and add a migration; never edit an existing one. Stay
compatible with the previous release, because migrations are not rolled back.

**Add an environment variable:** `env.ts` with a safe default, then `docker-compose.yml`,
`.env.example` and the table in `docs/deployment.md`.

## Tests

- Verify the decision and its reason, not only the status code.
- Test what must **not** happen: records unchanged, no approval filed, nothing of another customer shown.
- A fixed bug gets a test that failed before the fix.
- API tests use a real PostgreSQL. Only the ML service and AI provider are replaced by stand-ins.
- Do not weaken or skip a test to make it pass. Report failures with their output.

## Before you finish

1. `npm run check` passes.
2. If the agent's behaviour changed, `npm run evaluate` shows no unsafe action, and `docs/evaluation.md`
   matches the new numbers.
3. If the web app changed, `npm run e2e` passes.
4. The documentation still tells the truth, including the limits.
5. Commit, push or deploy only when asked.
