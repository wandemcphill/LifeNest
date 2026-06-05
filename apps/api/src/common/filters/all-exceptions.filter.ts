import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse();
    const request = context.getRequest();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : undefined;

    response.status(status).json({
      statusCode: status,
      requestId: request.requestId,
      path: request.url,
      method: request.method,
      timestamp: new Date().toISOString(),
      error:
        typeof exceptionResponse === 'object' && exceptionResponse !== null
          ? exceptionResponse
          : {
              message:
                typeof exceptionResponse === 'string'
                  ? exceptionResponse
                  : 'Something went wrong.',
            },
    });
  }
}
