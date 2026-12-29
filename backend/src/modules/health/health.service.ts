import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import { MlClient } from '../../common/ml/ml-client';
import { DatabaseHealthDto, HealthResponseDto, MlHealthDto } from './dto/health-response.dto';
import { overallStatus } from './lib/overall-status';

/** Leaves room for a suspended serverless database to resume. */
const DATABASE_TIMEOUT_MS = 5000;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mlClient: MlClient,
  ) {}

  async check(requestId: string): Promise<HealthResponseDto> {
    const [database, ml] = await Promise.all([this.checkDatabase(), this.checkMl(requestId)]);
    return {
      status: overallStatus(database.status, ml.status, ml.modelStatus === 'ready'),
      requestId,
      database,
      ml,
    };
  }

  private async checkDatabase(): Promise<DatabaseHealthDto> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Database timed out'));
      }, DATABASE_TIMEOUT_MS);
    });
    try {
      await Promise.race([this.prisma.$queryRaw`SELECT 1`, timeout]);
      return { status: 'up' };
    } catch (error) {
      this.logger.warn({ err: error }, 'Database health check failed');
      return { status: 'down' };
    } finally {
      clearTimeout(timer);
    }
  }

  private async checkMl(requestId: string): Promise<MlHealthDto> {
    if (!this.mlClient.isConfigured()) {
      return { status: 'not_configured', modelStatus: null, modelVersion: null };
    }
    try {
      return { status: 'up', ...(await this.mlClient.getHealth(requestId)) };
    } catch (error) {
      this.logger.warn({ err: error }, 'ML health check failed');
      return { status: 'down', modelStatus: null, modelVersion: null };
    }
  }
}
