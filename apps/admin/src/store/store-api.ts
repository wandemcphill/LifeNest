import { API_ENDPOINTS, type AuthResponseDto, type RefreshSessionDto } from '@lifenest/contracts';
import { resolveAdminApiBaseUrl } from '../lib/admin-runtime-config';

// The live auth endpoints return the refresh session alongside the tokens;
// the base AuthResponseDto omits it — same gap the console/platform-admin
// layers work around.
export interface StoreAuthResponse extends AuthResponseDto {
  readonly session: RefreshSessionDto;
}

export class StoreApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'StoreApiError';
    this.status = status;
    this.details = details;
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestOptions {
  readonly method?: HttpMethod;
  readonly body?: unknown;
  readonly token?: string;
}

export async function storeApiRequest<T>(
  path: string,
  { method = 'GET', body, token }: RequestOptions = {},
): Promise<T> {
  const response = await fetch(`${resolveAdminApiBaseUrl()}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'include',
    cache: 'no-store',
  });

  const payload = await parseResponse(response);

  if (!response.ok) {
    throw new StoreApiError(errorMessage(payload, response.status), response.status, payload);
  }

  return payload as T;
}

// --- auth (shared endpoints with console/mobile) ---

export function storeLogin(email: string, password: string, deviceId: string) {
  return storeApiRequest<StoreAuthResponse>(API_ENDPOINTS.auth.login, {
    method: 'POST',
    body: { email, password, deviceId },
  });
}

export function storeRefresh(refreshToken: string, deviceId?: string) {
  return storeApiRequest<StoreAuthResponse>(API_ENDPOINTS.auth.refresh, {
    method: 'POST',
    body: { refreshToken, deviceId },
  });
}

export function storeLogout(refreshToken: string) {
  return storeApiRequest<{ loggedOut: boolean }>(API_ENDPOINTS.auth.logout, {
    method: 'POST',
    body: { refreshToken },
  });
}

// --- storefronts ---

export type ProductApprovalStatus = 'pending' | 'approved' | 'rejected';
export type StorefrontOrderStatus = 'pending_payment' | 'paid' | 'processing' | 'fulfilled' | 'cancelled';
export type StorefrontLogisticsStatus =
  | 'not_started'
  | 'packing'
  | 'ready_for_pickup'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export interface StorefrontDto {
  readonly id: string;
  readonly ownerId: string;
  readonly name: string;
  readonly type: string;
  readonly verified: boolean;
  readonly followerCount: number;
  readonly createdAt: string;
}

export interface StorefrontProductDto {
  readonly id: string;
  readonly storefrontId: string;
  readonly name: string;
  readonly price: number;
  readonly stock: number;
  readonly lowStockThreshold?: number;
  readonly approvalStatus: ProductApprovalStatus;
  readonly active: boolean;
}

export interface StorefrontOrderItemDto {
  readonly productId: string;
  readonly quantity: number;
  readonly unitPrice: number;
}

export interface StorefrontOrderDto {
  readonly id: string;
  readonly storefrontId: string;
  readonly customerId: string;
  readonly status: StorefrontOrderStatus;
  readonly items: readonly StorefrontOrderItemDto[];
  readonly subtotalAmount: number;
  readonly logisticsFee: number;
  readonly totalAmount: number;
  readonly currency: string;
  readonly logistics: { readonly status: StorefrontLogisticsStatus };
  readonly createdAt: string;
}

export function myStorefronts(token: string) {
  return storeApiRequest<StorefrontDto[]>(API_ENDPOINTS.storefronts.mine, { token });
}

export function createStorefront(token: string, input: { name: string; type?: string }) {
  return storeApiRequest<StorefrontDto>(API_ENDPOINTS.storefronts.create, {
    method: 'POST',
    body: input,
    token,
  });
}

export function getStorefront(token: string, storefrontId: string) {
  return storeApiRequest<StorefrontDto>(withParams(API_ENDPOINTS.storefronts.detail, { id: storefrontId }), {
    token,
  });
}

export function listCatalog(token: string, storefrontId: string) {
  return storeApiRequest<StorefrontProductDto[]>(
    `${withParams(API_ENDPOINTS.storefronts.products, { id: storefrontId })}?includeUnapproved=true&includeInactive=true`,
    { token },
  );
}

export function addProduct(
  token: string,
  storefrontId: string,
  input: { name: string; price: number; stock?: number; lowStockThreshold?: number },
) {
  return storeApiRequest<StorefrontProductDto>(
    withParams(API_ENDPOINTS.storefronts.products, { id: storefrontId }),
    { method: 'POST', body: input, token },
  );
}

export function updateProductApproval(
  token: string,
  storefrontId: string,
  productId: string,
  status: ProductApprovalStatus,
) {
  return storeApiRequest<StorefrontProductDto>(
    withParams(API_ENDPOINTS.storefronts.productApproval, { id: storefrontId, productId }),
    { method: 'PATCH', body: { status }, token },
  );
}

export function updateInventory(
  token: string,
  storefrontId: string,
  productId: string,
  input: { stock?: number; stockDelta?: number; lowStockThreshold?: number },
) {
  return storeApiRequest<StorefrontProductDto>(
    withParams(API_ENDPOINTS.storefronts.productInventory, { id: storefrontId, productId }),
    { method: 'PATCH', body: input, token },
  );
}

export function listOrders(token: string, storefrontId: string) {
  return storeApiRequest<StorefrontOrderDto[]>(
    withParams(API_ENDPOINTS.storefronts.orders, { id: storefrontId }),
    { token },
  );
}

export function updateOrderStatus(token: string, orderId: string, status: StorefrontOrderStatus) {
  return storeApiRequest<StorefrontOrderDto>(
    withParams(API_ENDPOINTS.storefronts.orderStatus, { orderId }),
    { method: 'POST', body: { status }, token },
  );
}

export function updateOrderLogistics(
  token: string,
  orderId: string,
  input: { status?: StorefrontLogisticsStatus },
) {
  return storeApiRequest<StorefrontOrderDto>(
    withParams(API_ENDPOINTS.storefronts.orderLogistics, { orderId }),
    { method: 'PATCH', body: input, token },
  );
}

// Substitute `:param` path segments. Throws if a required param is missing so
// a malformed URL never silently reaches the API.
export function withParams(template: string, params: Record<string, string>): string {
  return template.replace(/:([a-zA-Z]+)/g, (_match, key: string) => {
    const value = params[key];
    if (value === undefined || value === '') {
      throw new Error(`Missing path parameter "${key}" for ${template}`);
    }
    return encodeURIComponent(value);
  });
}

async function parseResponse(response: Response) {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    return response.text();
  }
  return response.json();
}

function errorMessage(payload: unknown, status: number): string {
  const message = findMessage(payload);
  if (message) {
    return message;
  }
  if (status === 401) {
    return 'Your session is invalid or expired.';
  }
  if (status === 403) {
    return 'You do not have access to this storefront resource.';
  }
  return `Store API request failed with ${status}`;
}

function findMessage(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(findMessage).filter(Boolean).join(' ') || undefined;
  }
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  return findMessage(record.message) || findMessage(record.error);
}
