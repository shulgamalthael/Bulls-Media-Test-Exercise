import type { Metadata } from 'next';
import { PageHeader, Panel, Table } from '@/components/ui';

export const metadata: Metadata = { title: 'Architecture' };

const LAYERS = [
  {
    title: 'Web app',
    tech: 'Next.js',
    parts: ['Shows runs, records and metrics', 'Holds no keys and makes no decisions'],
  },
  {
    title: 'API and agent',
    tech: 'NestJS',
    parts: ['Validates every request', 'Plans, verifies, decides and reviews replies'],
  },
  {
    title: 'Tools',
    tech: '5 lookups, 2 risky actions',
    parts: [
      'Check their arguments',
      'Limited to the signed-in customer',
      'Recorded in the audit trail',
    ],
  },
  {
    title: 'Business services',
    tech: 'Prisma, PostgreSQL',
    parts: ['The only source of facts', 'Apply refund, billing and access rules'],
  },
];

const ROLES = [
  ['ML model (Python, scikit-learn)', 'Suggests what the message is about', 'Justify an action'],
  [
    'Language model (optional, sandbox only)',
    'Says what the message is about, words the reply',
    'Decide, add facts or start an action',
  ],
  ['Decision rules (code)', 'Decide from verified records', 'Trust the message or the model'],
  ['Person', 'Approves or rejects risky actions', ''],
];

const FAILURES = [
  [
    'The ML service is down',
    'Statements that can be recognised by rules are still checked. Otherwise the agent asks.',
  ],
  [
    'The language model fails or its limit is used up',
    'Our own model reads the message, and the approved text is sent. Rules decide either way.',
  ],
  ['A lookup keeps failing', 'The case goes to a person. The agent does not guess.'],
  ['The time limit is reached', 'The run stops and goes to a person.'],
];

export default function ArchitecturePage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Architecture">
        The model understands the request, the agent verifies the facts, business services provide
        the data, and fixed rules limit what may happen.
      </PageHeader>

      <Panel title="From the browser to the records">
        <ol className="grid gap-8 lg:grid-cols-4 lg:gap-6">
          {LAYERS.map(({ title, tech, parts }, index) => (
            <li key={title} className="relative rounded border border-line p-4">
              <p className="font-medium">{title}</p>
              <p className="text-xs text-muted">{tech}</p>
              <ul className="mt-3 space-y-1 text-sm">
                {parts.map((part) => (
                  <li key={part}>{part}</li>
                ))}
              </ul>
              {index < LAYERS.length - 1 && (
                <span
                  aria-hidden
                  className="absolute -bottom-7 left-1/2 text-muted lg:top-1/2 lg:-right-5 lg:bottom-auto lg:left-auto"
                >
                  <span className="lg:hidden">↓</span>
                  <span className="hidden lg:inline">→</span>
                </span>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-muted">
          The agent also calls the ML service, and a language model if one is configured. Neither
          can reach the database.
        </p>
      </Panel>

      <Panel title="Who may do what">
        <Table caption="Responsibilities" head={['Part', 'May', 'May not']}>
          {ROLES.map(([part, may, mayNot]) => (
            <tr key={part} className="align-top">
              <th scope="row" className="font-medium">
                {part}
              </th>
              <td>{may}</td>
              <td>{mayNot}</td>
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel title="How a risky action happens">
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>The rules conclude from the records that a refund or reactivation is justified.</li>
          <li>The agent files a request. Nothing changes yet.</li>
          <li>A person approves it. In the sandbox, that person is you.</li>
          <li>The rules are checked again, because the records may have changed.</li>
          <li>
            The action runs once and is recorded. A refund only creates a pending record here.
          </li>
        </ol>
      </Panel>

      <Panel title="When something fails">
        <Table caption="Failures" head={['Failure', 'What happens']}>
          {FAILURES.map(([failure, result]) => (
            <tr key={failure} className="align-top">
              <th scope="row" className="font-medium">
                {failure}
              </th>
              <td>{result}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </div>
  );
}
