import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { requestIdOf } from './request-id';

export interface ErrorBody {
  statusCode: number;
  error: string;
  messages: string[];
  requestId: string;
}

/** Unexpected errors are logged in full but reach the client only as a generic message. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(thrown: unknown, host: ArgumentsHost): void {
    const exception = isTooLarge(thrown)
      ? new PayloadTooLargeException('The request body is too large')
      : thrown;
    const http = host.switchToHttp();
    const requestId = requestIdOf(http.getRequest<Request>());
    const response = http.getResponse<Response>();

    const isHttp = exception instanceof HttpException;
    const statusCode = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    if (!isHttp) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    const body: ErrorBody = {
      statusCode,
      error: HttpStatus[statusCode] ?? 'ERROR',
      messages: isHttp ? extractMessages(exception) : ['Internal server error'],
      requestId,
    };
    response.status(statusCode).json(body);
  }
}

/** Express reports this with an error class of its own. */
function isTooLarge(error: unknown): boolean {
  return error instanceof Error && 'type' in error && error.type === 'entity.too.large';
}

function extractMessages(exception: HttpException): string[] {
  const payload = exception.getResponse();
  if (typeof payload === 'object' && 'message' in payload && Array.isArray(payload.message)) {
    return payload.message.map(String);
  }
  return [exception.message];
}
