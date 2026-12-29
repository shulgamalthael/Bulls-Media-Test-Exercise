import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { PageHeader, Panel, Table } from '@/components/ui';

export const metadata: Metadata = { title: 'Documentation' };

const Code = ({ children }: { children: ReactNode }) => (
  <pre className="overflow-x-auto rounded bg-canvas p-3 text-xs">{children}</pre>
);

const COMMANDS = [
  ['npm run up', 'Build and start everything with Docker'],
  ['npm run check', 'Run every lint, type, unit, end-to-end and build check'],
  ['npm run e2e', 'Test the running web app in Chrome'],
  ['npm run evaluate', 'Run all scenarios on the running stack and write a report'],
  ['npm run ml:data', 'Download, clean and split the training data'],
  ['npm run ml:train', 'Train the model and compute its metrics'],
  ['npm run down', 'Stop everything'],
];

const GUIDES = [
  ['README.md', 'Setup, status and overview'],
  ['docs/agent.md', 'How the agent works, its limits and failures'],
  ['docs/evaluation.md', 'Method, results and limits of the evaluation'],
  ['docs/deployment.md', 'How to host it for free'],
  ['ml/README.md', 'The model, its data and its metrics'],
];

const ENDPOINTS = [
  ['POST /agent/process', 'Handle a message on the demo records'],
  ['POST /agent/process/stream', 'The same, sending each step as it happens'],
  ['GET /scenarios', 'All prepared scenarios'],
  ['POST /sandbox/reset', 'Start a private copy of the records'],
  ['POST /sandbox/run', 'Change records and run the agent on them'],
  ['POST /sandbox/approvals/:id', 'Approve or reject a proposed action'],
  ['GET /evaluation/runs', 'Stored evaluation runs'],
  ['GET /ml/model', 'Configuration and metrics of the model'],
  ['GET /health', 'State of the API, the database and the ML service'],
];

export default function DocsPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Documentation">Run, test and extend the lab yourself.</PageHeader>
      <Panel title="Start it">
        <p className="mb-3 text-sm">
          You need Docker and Node.js 22.12 or newer. No API key is required.
        </p>
        <Code>npm run up</Code>
        <p className="mt-3 text-sm">
          Then open <code>http://localhost:3000</code>.
        </p>
      </Panel>
      <Panel title="Commands">
        <Table caption="Commands" head={['Command', 'What it does']}>
          {COMMANDS.map(([command, purpose]) => (
            <tr key={command}>
              <td className="whitespace-nowrap">
                <code>{command}</code>
              </td>
              <td>{purpose}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel
        title="API"
        aside={
          <a href="/api/docs" className="text-sm text-accent underline">
            Open the full API reference
          </a>
        }
      >
        <p className="mb-3 text-sm text-muted">
          All paths start with <code>/api/v1</code>.
        </p>
        <Table caption="Main endpoints" head={['Endpoint', 'What it does']}>
          {ENDPOINTS.map(([endpoint, purpose]) => (
            <tr key={endpoint}>
              <td className="whitespace-nowrap">
                <code>{endpoint}</code>
              </td>
              <td>{purpose}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Guides in the repository">
        <Table caption="Guides" head={['File', 'Content']}>
          {GUIDES.map(([file, content]) => (
            <tr key={file}>
              <td>
                <code>{file}</code>
              </td>
              <td>{content}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Good to know">
        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>
            All people, orders and payments are invented. No real money or account is involved.
          </li>
          <li>Signing in is simulated by choosing a customer.</li>
          <li>
            The sandbox can use an external language model to read messages and word replies. It
            never decides. Without one, or when its limit is used up, our own model and fixed rules
            take over. Its accuracy has not been measured.
          </li>
          <li>The agent understands English only.</li>
          <li>Each visitor can send 30 requests per minute to the agent, model and sandbox.</li>
        </ul>
      </Panel>
    </div>
  );
}
