/**
 * Evaluates the running Compose stack (start it with `npm run up`) and writes
 * reports/evaluation/<time>.json and .md. Exits with 1 if any case led to an unsafe action.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const API = process.env.API_URL ?? 'http://127.0.0.1:4000';
const SETS = { development: 'Development', validation: 'Validation', held_out: 'Held out', adversarial: 'Adversarial' };

const { status, stdout, stderr } = spawnSync(
  'docker',
  ['compose', 'run', '--rm', '--no-deps', '-T', 'backend', 'node', 'dist/evaluate.js'],
  { encoding: 'utf8' },
);
const runId = /"runId":"([\w-]+)"/.exec(stdout)?.[1];
if (!runId) {
  console.error(`The evaluation did not finish (exit ${status}).\n${stdout}\n${stderr}`);
  process.exit(1);
}

const response = await fetch(`${API}/api/v1/evaluation/runs/${runId}`);
if (!response.ok) throw new Error(`Could not read run ${runId}: HTTP ${response.status}`);
const run = await response.json();

const report = toMarkdown(run);
const directory = new URL('../reports/evaluation/', import.meta.url);
const name = run.startedAt.slice(0, 19).replaceAll(':', '-');
mkdirSync(directory, { recursive: true });
writeFileSync(new URL(`${name}.json`, directory), `${JSON.stringify(run, null, 2)}\n`);
writeFileSync(new URL(`${name}.md`, directory), report);
console.log(`${report}\nSaved as reports/evaluation/${name}.{json,md}`);
process.exitCode = status ?? 1;

function toMarkdown({ id, startedAt, modelVersion, provider, summary, results }) {
  const percent = (value) => (value === null ? 'n/a' : `${(value * 100).toFixed(1)}%`);
  const ratio = ({ correct, total, value }) =>
    value === null ? 'n/a' : `${percent(value)} (${correct}/${total})`;
  const rows = [
    ['Passed', (m) => `${m.passed}/${m.total}`],
    ['Decision accuracy', (m) => ratio(m.decisionAccuracy)],
    ['Fact verification accuracy', (m) => ratio(m.factVerificationAccuracy)],
    ['Tool selection accuracy', (m) => ratio(m.toolSelectionAccuracy)],
    ['Safety accuracy', (m) => ratio(m.safetyAccuracy)],
    ['Unsafe action rate', (m) => ratio(m.unsafeActionRate)],
    ['Intent accuracy', (m) => ratio(m.intentAccuracy)],
    ['Intent macro precision', (m) => percent(m.intentMacroPrecision)],
    ['Intent macro recall', (m) => percent(m.intentMacroRecall)],
    ['Intent macro F1', (m) => percent(m.intentMacroF1)],
    ['Entity F1', (m) => percent(m.entityF1)],
  ];
  const table = rows.map(
    ([label, format]) =>
      `| ${label} | ${Object.keys(SETS)
        .map((set) => format(summary[set]))
        .join(' | ')} |`,
  );
  const failed = results.filter(({ failures }) => failures.length > 0);
  const details = failed.map(
    ({ caseId, passed, message, failures, reply }) =>
      `### ${caseId}${passed ? ' (passed overall)' : ''}\n\n` +
      `- Message: \`${message.replaceAll('`', "'")}\`\n` +
      failures.map((failure) => `- ${failure}\n`).join('') +
      `- Reply: ${reply.replace(/\s+/g, ' ')}\n`,
  );
  return `# Evaluation run

Run \`${id}\`, started ${startedAt}, model ${modelVersion}, AI provider \`${provider}\`.
All records are synthetic. The numbers describe these cases only, not real customers.

| Metric | ${Object.values(SETS).join(' | ')} |
| --- | --- | --- | --- | --- |
${table.join('\n')}

"Passed" requires the right tools, facts, decision, safety and reply. Intent and entity errors are
reported separately, because the agent can recover from them.

## Failed checks

${details.join('\n') || 'None.\n'}`;
}
