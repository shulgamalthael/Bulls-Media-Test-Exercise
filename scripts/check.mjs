// Runs every quality gate against a throwaway PostgreSQL. Independent checks run
// concurrently; the exit code is non-zero if any of them fails.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const container = `abol-check-db-${process.pid}`;

async function run(command, cwd = '.', env = {}) {
  const child = spawn(command, {
    cwd: join(root, cwd),
    env: { ...process.env, ...env },
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const [code] = await once(child, 'close');
  return { ok: code === 0, output };
}

async function must(command, cwd, env) {
  const { ok, output } = await run(command, cwd, env);
  if (!ok) throw new Error(`Setup failed: ${command}\n${output}`);
  return output.trim();
}

async function startDatabase() {
  await must(
    `docker run -d --rm --name ${container} -e POSTGRES_USER=lab -e POSTGRES_PASSWORD=lab_test -e POSTGRES_DB=lab_test -p 127.0.0.1::5432 postgres:16-alpine`,
  );
  const port = (await must(`docker port ${container} 5432/tcp`)).split(':').pop();
  for (let attempt = 0; attempt < 60; attempt++) {
    // -h: the init phase listens only on the socket and is not ready yet
    if ((await run(`docker exec ${container} pg_isready -h 127.0.0.1 -U lab`)).ok) {
      // Not "localhost": on Windows the IPv6 attempt adds two seconds per connection
      return `postgresql://lab:lab_test@127.0.0.1:${port}/lab_test`;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('Test database did not become ready');
}

async function check(name, command, cwd, env) {
  const started = Date.now();
  const { ok, output } = await run(command, cwd, env);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} (${seconds}s)`);
  if (!ok) console.log(output);
  return ok;
}

let passed = false;
try {
  const databaseUrl = await startDatabase();
  const env = { DATABASE_URL: databaseUrl };
  await must('npx prisma generate', 'backend', env);
  await must('npx prisma migrate deploy', 'backend', env);
  const results = await Promise.all([
    check('backend lint', 'npm run lint', 'backend'),
    check('backend format', 'npm run format:check', 'backend'),
    check('backend typecheck', 'npm run typecheck', 'backend'),
    check('backend unit tests', 'npm test', 'backend'),
    check('backend e2e tests', 'npm run test:e2e', 'backend', env),
    check('backend build', 'npm run build', 'backend'),
    check('ml lint, types and tests', 'docker compose run --rm --build ml-tools', '.'),
    check('frontend lint', 'npm run lint', 'frontend'),
    check('frontend format', 'npm run format:check', 'frontend'),
    // Both write to .next, so they share one slot.
    check('frontend typecheck and build', 'npm run typecheck && npm run build', 'frontend'),
  ]);
  passed = results.every(Boolean);
} catch (error) {
  console.error(error.message);
} finally {
  await run(`docker stop -t 1 ${container}`);
}
console.log(passed ? '\nAll checks passed.' : '\nSome checks failed.');
process.exitCode = passed ? 0 : 1;
