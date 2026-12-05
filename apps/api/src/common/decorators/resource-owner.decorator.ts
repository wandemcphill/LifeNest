import { SetMetadata } from '@nestjs/common';

export interface ResourceOwnerOptions {
  readonly params?: readonly string[];
  readonly body?: readonly string[];
  readonly query?: readonly string[];
  readonly skip?: boolean;
}

export const RESOURCE_OWNER_KEY = 'resourceOwner';

export const ResourceOwner = (options: ResourceOwnerOptions) =>
  SetMetadata(RESOURCE_OWNER_KEY, options);
