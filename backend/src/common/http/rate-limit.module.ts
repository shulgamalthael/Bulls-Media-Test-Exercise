import { Module } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { Env } from '../config/env';

const MINUTE_MS = 60_000;

/** All visitors together may send this many times what one visitor may. */
const TOTAL_FACTOR = 5;

const isRead = (context: ExecutionContext): boolean =>
  context.switchToHttp().getRequest<Request>().method === 'GET';

/**
 * Limits the requests that make the agent or model work. Reads are cheap and not limited.
 * Counters live in memory, which is enough for one instance; several would need a shared store.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const limit = config.get('RATE_LIMIT_PER_MINUTE', { infer: true });
        return {
          throttlers: [
            { ttl: MINUTE_MS, limit },
            // Holds even if a caller manages to look like many different visitors.
            {
              name: 'total',
              ttl: MINUTE_MS,
              limit: limit * TOTAL_FACTOR,
              getTracker: () => 'everyone',
              setHeaders: false,
            },
          ],
          skipIf: isRead,
          // The default key contains the route, which would give each route its own allowance.
          generateKey: (_context: ExecutionContext, tracker: string, name: string) =>
            `${name}:${tracker}`,
          errorMessage: 'Too many requests. Please wait a minute and try again.',
        };
      },
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class RateLimitModule {}
