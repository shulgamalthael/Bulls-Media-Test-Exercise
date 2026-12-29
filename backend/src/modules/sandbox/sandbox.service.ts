import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ApprovalsService } from '../agent/approvals.service';
import { Orchestrator } from '../agent/orchestrator';
import { RecordsService } from '../records/records.service';
import { DEMO_AS_OF, DEMO_RECORDS } from '../workspaces/fixtures/demo-records';
import { WorkspacesService } from '../workspaces/workspaces.service';
import type {
  ApprovalResultDto,
  DecideApprovalDto,
  ResetSandboxDto,
  RunSandboxDto,
  SandboxDto,
  SandboxRunDto,
} from './dto/sandbox.dto';
import { SandboxEditor } from './sandbox-editor';

const LIFETIME_MS = 2 * 60 * 60 * 1000;
/** The oldest sandboxes make room for new ones, so visitors cannot fill the database. */
const MAX_SANDBOXES = 100;

/** Private copies of the demo records. They expire and never touch the shared demo. */
@Injectable()
export class SandboxService {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly editor: SandboxEditor,
    private readonly records: RecordsService,
    private readonly orchestrator: Orchestrator,
    private readonly approvals: ApprovalsService,
  ) {}

  async reset({ customerId, sandboxId: previous }: ResetSandboxDto): Promise<SandboxDto> {
    if (!DEMO_RECORDS.customers.some(({ id }) => id === customerId)) {
      throw new NotFoundException('No customer with this ID');
    }
    if (previous !== undefined && (await this.workspaces.isOpenSandbox(previous))) {
      await this.workspaces.remove(previous);
    }
    await this.workspaces.pruneSandboxes(MAX_SANDBOXES - 1);
    const sandboxId = randomUUID();
    const expiresAt = new Date(Date.now() + LIFETIME_MS);
    await this.workspaces.replace(sandboxId, 'SANDBOX', DEMO_RECORDS, expiresAt);
    return {
      sandboxId,
      expiresAt,
      today: DEMO_AS_OF,
      languageModel: this.orchestrator.languageModel,
      quotaResetsAt: this.orchestrator.quotaResetsAt,
      records: await this.records.get({ workspaceId: sandboxId, customerId }),
    };
  }

  async run(
    { sandboxId, customerId, message, changes }: RunSandboxDto,
    requestId: string,
  ): Promise<SandboxRunDto> {
    await this.assertOpen(sandboxId);
    const scope = { workspaceId: sandboxId, customerId };
    if (changes) await this.editor.apply(scope, changes, DEMO_AS_OF);
    const response = await this.orchestrator.process({
      ...scope,
      message,
      requestId,
      useLanguageModel: true,
    });
    return { response, records: await this.records.get(scope) };
  }

  /** The person's decision about an action the agent proposed. */
  async decide(
    approvalId: string,
    { sandboxId, decision }: DecideApprovalDto,
    requestId: string,
  ): Promise<ApprovalResultDto> {
    await this.assertOpen(sandboxId);
    const { customerId, status, reason } =
      decision === 'approve'
        ? await this.approvals.approve(sandboxId, approvalId, requestId)
        : await this.approvals.reject(sandboxId, approvalId);
    const records = await this.records.get({ workspaceId: sandboxId, customerId });
    return { status, reason, records };
  }

  private async assertOpen(sandboxId: string): Promise<void> {
    if (!(await this.workspaces.isOpenSandbox(sandboxId))) {
      throw new NotFoundException('This sandbox has expired. Reset it to continue.');
    }
  }
}
