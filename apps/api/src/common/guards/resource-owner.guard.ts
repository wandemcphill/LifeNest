import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { canManageSecurity } from '../auth/roles';
import type { RequestUser } from '../auth/current-user.decorator';
import {
  RESOURCE_OWNER_KEY,
  type ResourceOwnerOptions,
} from '../decorators/resource-owner.decorator';

@Injectable()
export class ResourceOwnerGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user as RequestUser | undefined;
    const params = request.params ?? {};
    const body = request.body ?? {};
    const query = request.query ?? {};
    const ownerOptions = this.reflector.getAllAndOverride<ResourceOwnerOptions>(
      RESOURCE_OWNER_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (ownerOptions?.skip) {
      return true;
    }

    const ownerId = this.firstOwnerValue(ownerOptions, params, body, query);

    if (!ownerId) {
      throw new ForbiddenException('You do not have access to this resource.');
    }

    if (user?.id === ownerId || canManageSecurity(user?.role)) {
      return true;
    }

    throw new ForbiddenException('You do not have access to this resource.');
  }

  private firstOwnerValue(
    ownerOptions: ResourceOwnerOptions | undefined,
    params: Record<string, unknown>,
    body: Record<string, unknown>,
    query: Record<string, unknown>,
  ): unknown {
    const options =
      ownerOptions ?? {
        params: ['userId', 'accountId', 'ownerId'],
        body: ['userId', 'accountId'],
        query: ['userId', 'accountId'],
      };

    return (
      this.firstValue(params, options.params) ??
      this.firstValue(body, options.body) ??
      this.firstValue(query, options.query)
    );
  }

  private firstValue(
    source: Record<string, unknown>,
    fields: readonly string[] | undefined,
  ): unknown {
    for (const field of fields ?? []) {
      if (source[field]) {
        return source[field];
      }
    }

    return undefined;
  }
}
