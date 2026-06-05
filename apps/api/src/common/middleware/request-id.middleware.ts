import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { compactCorrelation, optionalString } from '../observability/runtime-logger';

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(request: any, response: any, next: () => void) {
    const requestId = request.headers['x-request-id'] || randomUUID();
    request.requestId = Array.isArray(requestId) ? requestId[0] : requestId;
    request.observabilityCorrelation = compactCorrelation({
      requestId: request.requestId,
      correlationId: optionalString(request.headers['x-correlation-id']),
    });
    response.setHeader('x-request-id', request.requestId);
    next();
  }
}
