# Deployment on free hosting

**Status: nothing is deployed yet.** The images and the local stack are tested. The steps below follow
the providers' documentation, checked in December 2026. The migration and seed commands and both images
were rehearsed locally, the images with Render's memory and CPU limits; the hosts themselves were not used.

| Part | Host | Why it fits |
| --- | --- | --- |
| Web app | Vercel Hobby | Builds Next.js directly from the repository |
| API | Render free web service | Runs the Docker image |
| ML service | Render free web service | The trained model is inside the image; nothing is trained or downloaded |
| Database | Neon free | PostgreSQL that sleeps when unused |

```mermaid
flowchart LR
  B[Browser] --> V[Vercel: web app]
  V -->|/api| A[Render: API]
  A --> M[Render: ML service]
  A --> N[(Neon)]
  G[GitHub Actions: Deploy] -->|migrate, seed| N
  G -->|settings, deploy| A
  G -->|deploy| M
```

Render's free plan has no pre-deploy command, shell or one-off jobs. The **Deploy** workflow in GitHub
therefore migrates and seeds the database first, copies the settings to Render, and then deploys both
services. All secrets are entered once, in GitHub.

## 1. Database (Neon)

1. Create a project, preferably in the same region as Render (`render.yaml` uses Frankfurt).
2. Copy the **direct** connection string; its host has no `-pooler`. The API runs as one instance with
   its own small pool, and migrations need a direct connection.
3. Set its parameters to `?sslmode=require&connect_timeout=15`, so that waking up is not an error.

The local stack uses PostgreSQL 16. The migrations and API tests also pass on PostgreSQL 18, which Neon
may choose for a new project.

## 2. API and ML service (Render)

1. Choose **New > Blueprint** and select the repository. Render reads [`render.yaml`](../render.yaml),
   which sets the Dockerfiles, health checks and variables.
   It asks for no values. If Render starts a first deployment of `abol-api` by itself, that one fails,
   because the database address is still missing.
2. In the [account settings](https://dashboard.render.com/u/settings?add-api-key), create an API key for
   the workspace of these services. It needs these permissions and no others:
   - *Web and private services*: Read
   - *Environment variables and secret files*: Write
   - *Run deployments*: Run, which includes reading their status

| Service | Build | Start | Health check |
| --- | --- | --- | --- |
| API | `backend/Dockerfile` | `node dist/main.js` | `/api/v1/health/live` |
| ML | `ml/Dockerfile` | `uvicorn src.inference.app:app` | `/health` |

The API's health check does not query the database, because polling it would keep Neon awake.

## 3. Deploy workflow (GitHub)

Create an environment named `production` with these secrets, then run **Actions > Deploy**:

| Secret | Value |
| --- | --- |
| `DATABASE_URL` | The connection string from step 1 |
| `RENDER_API_KEY` | The API key from step 2 |
| `OPENAI_API_KEY` | Optional: a key from [OpenRouter](https://openrouter.ai/settings/keys) for the sandbox's language model |

[`scripts/deploy-render.mjs`](../scripts/deploy-render.mjs) sends `DATABASE_URL`, `OPENAI_API_KEY` and the
address of the ML service to `abol-api`, deploys both services and waits until they run. The summary of
the run shows both addresses. To change a secret, update it in GitHub and run **Deploy** again. The script
was tested against a stand-in for Render's API only.

The seed step restores the demo records and evaluates each new model version once, so the Evaluation
page has measured results. If only the agent changed, run the evaluation again by hand; see below.

## 4. Web app (Vercel)

1. Import the repository and set **Root Directory** to `frontend`. Vercel detects Next.js; keep its
   build command, `next build`.
2. Set the environment variable `BACKEND_URL` to the API's address, such as
   `https://abol-api.onrender.com`, without a trailing slash. The build stops without it.
3. Deploy. The value is fixed at build time, so redeploy after changing it.

The browser calls only the Vercel domain, which forwards `/api`. The API therefore needs no
cross-origin access; leave `CORS_ORIGINS` empty unless another site must call it directly.

## 5. Verify

1. `https://<api>/api/v1/health` returns `"status":"ok"`. The first call may take about a minute and
   show the ML service as down; repeat it.
2. `https://<ml>/health` returns `"model_status":"ready"`.
3. Run the browser tests against the deployed site. They cover the demo, tracing, sandbox isolation,
   approval, the model, the evaluation, error handling and phone layout:

   ```sh
   BASE_URL=https://<web app> npm run e2e
   ```

4. Check `TRUSTED_PROXIES`, which depends on how many proxies the hosts use. Click **Classify** on the
   ML Model page on two different networks, such as Wi-Fi and mobile data, and read the
   `x-ratelimit-remaining` response header in the browser's network tab:
   - Both count down separately: correct.
   - They share one counter: raise the value by one.

   Then call `https://<web app>/api/v1/ml/predict` several times with a different invented
   `X-Forwarded-For` header each time. If the counter does not go down, the value is too high.
5. Add the public addresses to the README only after all of this has passed.

## Environment variables

| Service | Variable | Default | Meaning |
| --- | --- | --- | --- |
| API | `DATABASE_URL` | required | PostgreSQL connection string. **Secret.** |
| API | `ML_SERVICE_URL` | none | Without it, the agent works from checkable claims alone |
| API | `ML_TIMEOUT_MS` | 3000 | Time limit of one ML call |
| API | `TRUSTED_PROXIES` | 0 | Proxies whose `X-Forwarded-For` entries are believed |
| API | `RATE_LIMIT_PER_MINUTE` | 30 | Agent, model and sandbox requests per visitor; all visitors together get five times this |
| API | `CORS_ORIGINS` | none | Exact origins that may call the API directly, comma-separated |
| API | `AI_PROVIDER` | `mock` | `openai` lets a language model read and answer sandbox messages |
| API | `OPENAI_API_KEY`, `OPENAI_MODEL` | none | Needed for `openai`; otherwise the mock is used. The key is **secret.** |
| API | `OPENAI_BASE_URL` | `https://api.openai.com/v1` | OpenRouter: `https://openrouter.ai/api/v1`, Gemini: `https://generativelanguage.googleapis.com/v1beta/openai` |
| API | `OPENAI_REASONING_EFFORT` | none set | `none` to `high`, for models that accept it. Without it, answers can exceed the time limit |
| API | `OPENAI_PLANS_LOOKUPS` | `false` | `true` also asks the model for lookups, at two or more extra requests per message |
| API | `LOG_LEVEL` | `info` | |
| API, ML | `PORT` | 4000, 8000 | Set by Render |
| Web app | `BACKEND_URL` | `http://localhost:4000` | Read at build time only; never sent to the browser |

The web app holds no secrets. Compose sets the values for local use; [`.env.example`](../.env.example)
lists what can be changed there.

## What free hosting means

- **Language model.** Both options below were tried with real requests in December 2026. One sandbox
  message costs two requests, all visitors share the limits, and beyond them our own model answers.

  | | OpenRouter (preset in `render.yaml`) | Gemini free tier (preset in `.env.example`) |
  | --- | --- | --- |
  | Model | `nvidia/nemotron-3.5-super-vl:free` | `gemini-3.5-flash-lite` |
  | `OPENAI_REASONING_EFFORT` | `none` | `minimal` |
  | Limits | [20 a minute, 50 a day](https://openrouter.ai/docs/api-reference/limits) | 15 a minute; the daily limit is shown in [AI Studio](https://aistudio.google.com/rate-limit) |
  | Public website | No rule against it found | [Not allowed](https://aistudio.google.com/docs/terms) for visitors from the EEA, Switzerland or the UK |
  | Messages | The model's operator may store them | Used to improve Google's products and may be read by people |

  Free models come and go. A replacement must support `structured_outputs`.
- **Cold starts.** Render stops a service after 15 idle minutes and needs about a minute to wake it.
  The API wakes the ML service when it starts. Until that is ready, the agent answers with reduced
  capability and says so. The web app shows a notice on every page while a service starts, and then
  loads what had failed.
- **Hours.** All free Render services of a workspace share 750 hours a month. Two services that never
  sleep would need about 1,460, so do not keep them awake with a pinger.
- **Small machines.** A service gets 512 MB of memory and a tenth of a CPU. Under the same limits on a
  laptop, the API used about 55 MB and the ML service about 110 MB, the API needed 10 to 35 seconds to
  start (65 when both started together on a busy machine), and an agent run took 1 to 2 seconds.
- **Database.** Neon allows 1 GB and 100 compute hours a month per project, and sleeps after five idle
  minutes. The API drops idle connections before that. The audit trail is never pruned and grows by
  about 1 kB per tool call.
- **Rate limits** are counted in memory. They reset with the service and assume a single instance.
- **The ML service is public.** It is stateless and holds only the model, but strangers could use up
  its hours.
- **Vercel Hobby** is meant for personal projects; check its terms before commercial use. Requests to
  the API may take up to 120 seconds, which covers a cold start.

## Operating it

`npm audit` reports high-severity findings in the Prisma command-line tool (`effect`). The API image
does not contain it; only the migration image does, which runs briefly and takes no outside input.

Both commands work from a clone with Docker, against any database:

```sh
# Restore the demo records
DATABASE_URL="<connection string>" docker compose run --rm --build --no-deps -e DATABASE_URL seed

# Evaluate again and store the result for the Evaluation page
docker compose up --build --wait --no-deps ml
DATABASE_URL="<connection string>" docker compose run --rm --build --no-deps -e DATABASE_URL backend node dist/evaluate.js
```

To undo a release, use **Rollback** on Render and Vercel. Migrations are not rolled back, so a schema
change must stay compatible with the previous version.

## Sources

Render: [free plan](https://render.com/docs/free), [Blueprint reference](https://render.com/docs/blueprint-spec),
[API](https://render.com/docs/api). Neon: [plans](https://neon.com/docs/introduction/plans),
[Prisma](https://neon.com/docs/guides/prisma). Vercel: [rewrites](https://vercel.com/docs/routing/rewrites),
[request headers](https://vercel.com/docs/headers/request-headers), [limits](https://vercel.com/docs/limits),
[monorepos](https://vercel.com/docs/monorepos).
