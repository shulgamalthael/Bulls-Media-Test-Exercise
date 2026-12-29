// Copies the settings from the environment (GitHub secrets) to Render, deploys both services and
// waits until they run. Never prints a value: Render's answers repeat them.
import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const { RENDER_API_KEY, DATABASE_URL, OPENAI_API_KEY, GITHUB_SHA, GITHUB_STEP_SUMMARY } =
  process.env;
const API = process.env.RENDER_API_URL ?? 'https://api.render.com/v1';
const POLL_MS = Number(process.env.POLL_MS ?? 10_000);
const DEADLINE = Date.now() + 15 * 60_000;
const FAILED = ['build_failed', 'update_failed', 'pre_deploy_failed', 'canceled', 'deactivated'];

async function render(method, path, body) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${RENDER_API_KEY}`, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Render answered ${response.status} to ${method} ${path}`);
  return response.json();
}

async function findService(name) {
  const found = await render('GET', `/services?name=${name}&limit=100`);
  // Whether Render's filter matches exactly is not documented.
  const service = found.map((item) => item.service).find((item) => item.name === name);
  if (!service) throw new Error(`Render has no service "${name}". Create the Blueprint first`);
  return { id: service.id, name, url: service.serviceDetails.url };
}

const setVariable = ({ id }, key, value) =>
  render('PUT', `/services/${id}/env-vars/${key}`, { value });

async function deploy({ id, name }) {
  const { id: deployId } = await render('POST', `/services/${id}/deploys`, {
    commitId: GITHUB_SHA,
  });
  for (;;) {
    const { status } = await render('GET', `/services/${id}/deploys/${deployId}`);
    console.log(`${name}: ${status}`);
    if (status === 'live') return;
    if (FAILED.includes(status)) throw new Error(`${name} ended as ${status}; see its Render log`);
    if (Date.now() > DEADLINE) throw new Error(`${name} did not become live in time`);
    await sleep(POLL_MS);
  }
}

const [ml, api] = [await findService('abol-ml'), await findService('abol-api')];
await setVariable(api, 'DATABASE_URL', DATABASE_URL);
await setVariable(api, 'ML_SERVICE_URL', ml.url);
if (OPENAI_API_KEY) await setVariable(api, 'OPENAI_API_KEY', OPENAI_API_KEY);
else console.log('No OPENAI_API_KEY: the sandbox will use the project’s own model');
await Promise.all([deploy(ml), deploy(api)]);

const summary = `ML service: ${ml.url}\n\nAPI, the BACKEND_URL for Vercel: ${api.url}\n`;
console.log(summary);
if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, summary);
