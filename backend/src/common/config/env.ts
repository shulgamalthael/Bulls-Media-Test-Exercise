import { plainToInstance, Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  validateSync,
} from 'class-validator';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const AI_PROVIDERS = ['mock', 'openai'] as const;

const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high'] as const;

const emptyToUndefined = ({ value }: { value: unknown }): unknown =>
  value === '' ? undefined : value;

const toNumber = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? Number(value) : value;

const toBoolean = ({ value }: { value: unknown }): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

const toList = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string'
    ? value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : value;

export class Env {
  @Transform(toNumber)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @IsString()
  @IsNotEmpty()
  @Matches(/^postgres(ql)?:\/\//, { message: 'DATABASE_URL must be a PostgreSQL URL' })
  DATABASE_URL!: string;

  @IsIn(LOG_LEVELS)
  LOG_LEVEL: (typeof LOG_LEVELS)[number] = 'info';

  /** Comma-separated browser origins allowed to call the API directly. Empty allows none. */
  @Transform(toList)
  @IsArray()
  @Matches(/^https?:\/\/[^/*\s]+$/, {
    each: true,
    message: 'CORS_ORIGINS must list exact origins without wildcards, paths or trailing slashes',
  })
  CORS_ORIGINS: string[] = [];

  /**
   * How many proxies in front of the API append the caller's address to X-Forwarded-For.
   * Too low: visitors share one rate limit. Too high: callers can invent addresses.
   */
  @Transform(toNumber)
  @IsInt()
  @Min(0)
  @Max(5)
  TRUSTED_PROXIES: number = 0;

  /** Agent, model and sandbox requests one visitor may send per minute. */
  @Transform(toNumber)
  @IsInt()
  @Min(1)
  @Max(10000)
  RATE_LIMIT_PER_MINUTE: number = 30;

  /** Optional: the backend starts without an ML service and reports itself as degraded. */
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  ML_SERVICE_URL?: string;

  @Transform(toNumber)
  @IsInt()
  @Min(100)
  @Max(30000)
  ML_TIMEOUT_MS: number = 3000;

  @IsIn(AI_PROVIDERS)
  AI_PROVIDER: (typeof AI_PROVIDERS)[number] = 'mock';

  /** Used only when AI_PROVIDER is openai. Without a key and model the mock is used instead. */
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  OPENAI_API_KEY?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  OPENAI_MODEL?: string;

  @IsUrl({ require_tld: false, require_protocol: true })
  OPENAI_BASE_URL: string = 'https://api.openai.com/v1';

  /** How long a reasoning model may think. Unset: the model's default. Not every model accepts it. */
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsIn(REASONING_EFFORTS)
  OPENAI_REASONING_EFFORT?: (typeof REASONING_EFFORTS)[number];

  /** Costs two or more extra requests per message. The rules find every required lookup anyway. */
  @Transform(toBoolean)
  @IsBoolean()
  OPENAI_PLANS_LOOKUPS: boolean = false;
}

/** Reports which variables are invalid without echoing their values, which may be secrets. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const env = plainToInstance(Env, raw, { exposeDefaultValues: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors
      .map((e) => `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`)
      .join('; ');
    throw new Error(`Invalid environment configuration. ${details}`);
  }
  return env;
}
