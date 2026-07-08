import {
  API_ENDPOINTS,
  type AuthResponseDto,
  type CreateOrganizationInput,
  type InstitutionPlanTier,
  type InventoryAlert,
  type InventoryItem,
  type InventoryMovement,
  type InventoryMovementKind,
  type InviteMemberInput,
  type LicenseAgreement,
  type LicenseListing,
  type OrgCapability,
  type OrgCapabilityGrant,
  type OrganizationBranch,
  type OrganizationSummary,
  type OrgBooking,
  type OrgBookingStatus,
  type OrgMembership,
  type OrgMemberRole,
  type OrgSalesSummary,
  type RefreshSessionDto,
  type ServiceListing,
  type VerificationTier,
} from '@lifenest/contracts';
import { resolveAdminApiBaseUrl } from '../lib/admin-runtime-config';

// The live auth endpoints return the refresh session alongside the tokens; the
// base AuthResponseDto omits it (same gap the platform-admin layer works
// around), so the console models the full payload explicitly.
export interface ConsoleAuthResponse extends AuthResponseDto {
  readonly session: RefreshSessionDto;
}

// A single fetch wrapper shared by the console. Mirrors the platform-admin
// client's error semantics but is org-persona agnostic (no admin-role coupling).

export class ConsoleApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ConsoleApiError';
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

export async function consoleApiRequest<T>(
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
    throw new ConsoleApiError(errorMessage(payload, response.status), response.status, payload);
  }

  return payload as T;
}

// --- auth ---

export function consoleLogin(email: string, password: string, deviceId: string) {
  return consoleApiRequest<ConsoleAuthResponse>(API_ENDPOINTS.auth.login, {
    method: 'POST',
    body: { email, password, deviceId },
  });
}

export function consoleRefresh(refreshToken: string, deviceId?: string) {
  return consoleApiRequest<ConsoleAuthResponse>(API_ENDPOINTS.auth.refresh, {
    method: 'POST',
    body: { refreshToken, deviceId },
  });
}

export function consoleLogout(refreshToken: string) {
  return consoleApiRequest<{ loggedOut: boolean }>(API_ENDPOINTS.auth.logout, {
    method: 'POST',
    body: { refreshToken },
  });
}

// --- organizations ---

// Matches the organizations `:id/capabilities` controller response exactly.
export interface OrganizationCapabilitiesDto {
  readonly capabilities: readonly OrgCapability[];
  readonly grants: readonly OrgCapabilityGrant[];
}

export interface CreateBranchInput {
  readonly name: string;
  readonly districtCode?: string;
  readonly address?: string;
  readonly phone?: string;
}

export function createOrganization(token: string, input: CreateOrganizationInput) {
  return consoleApiRequest<OrganizationSummary>(API_ENDPOINTS.organizations.create, {
    method: 'POST',
    body: input,
    token,
  });
}

export function getOrganization(token: string, id: string) {
  return consoleApiRequest<OrganizationSummary>(
    withParams(API_ENDPOINTS.organizations.get, { id }),
    { token },
  );
}

export function setOrganizationPlan(token: string, id: string, tier: InstitutionPlanTier) {
  return consoleApiRequest<OrganizationSummary>(
    withParams(API_ENDPOINTS.organizations.setPlan, { id }),
    { method: 'POST', body: { tier }, token },
  );
}

export interface VerificationSubmissionDto {
  readonly id: string;
  readonly organizationId: string;
  readonly requestedTier: VerificationTier;
  readonly status: 'pending' | 'approved' | 'rejected';
  readonly documentUrl?: string;
  readonly licenseNumber?: string;
  readonly createdAt: string;
}

export function submitVerification(
  token: string,
  id: string,
  input: { requestedTier: VerificationTier; documentUrl?: string; licenseNumber?: string },
) {
  return consoleApiRequest<VerificationSubmissionDto>(
    withParams(API_ENDPOINTS.organizations.submitVerification, { id }),
    { method: 'POST', body: input, token },
  );
}

export function getOrganizationCapabilities(token: string, id: string) {
  return consoleApiRequest<OrganizationCapabilitiesDto>(
    withParams(API_ENDPOINTS.organizations.capabilities, { id }),
    { token },
  );
}

export function listBranches(token: string, id: string) {
  return consoleApiRequest<OrganizationBranch[]>(
    withParams(API_ENDPOINTS.organizations.listBranches, { id }),
    { token },
  );
}

export function createBranch(token: string, id: string, input: CreateBranchInput) {
  return consoleApiRequest<OrganizationBranch>(
    withParams(API_ENDPOINTS.organizations.createBranch, { id }),
    { method: 'POST', body: input, token },
  );
}

export function listMembers(token: string, id: string) {
  return consoleApiRequest<OrgMembership[]>(
    withParams(API_ENDPOINTS.organizations.listMembers, { id }),
    { token },
  );
}

export function inviteMember(token: string, input: InviteMemberInput) {
  return consoleApiRequest<OrgMembership>(
    withParams(API_ENDPOINTS.organizations.inviteMember, { id: input.organizationId }),
    { method: 'POST', body: input, token },
  );
}

export function setMemberRole(token: string, membershipId: string, role: OrgMemberRole) {
  return consoleApiRequest<OrgMembership>(
    withParams(API_ENDPOINTS.organizations.setMemberRole, { membershipId }),
    { method: 'POST', body: { role }, token },
  );
}

export function removeMember(token: string, membershipId: string) {
  return consoleApiRequest<{ removed: boolean }>(
    withParams(API_ENDPOINTS.organizations.removeMember, { membershipId }),
    { method: 'DELETE', token },
  );
}

// --- inventory (append-only movement ledger; onHand is derived) ---

export interface CreateInventoryItemInput {
  readonly name: string;
  readonly unitPriceNgn: number;
  readonly sku?: string;
  readonly branchId?: string;
  readonly prescriptionRequired?: boolean;
  readonly lowStockThreshold?: number;
  readonly expiresAt?: string;
  readonly initialStock?: number;
}

export function listInventory(token: string, orgId: string) {
  return consoleApiRequest<InventoryItem[]>(
    withParams(API_ENDPOINTS.organizations.inventory, { orgId }),
    { token },
  );
}

export function createInventoryItem(token: string, orgId: string, input: CreateInventoryItemInput) {
  return consoleApiRequest<InventoryItem>(
    withParams(API_ENDPOINTS.organizations.inventory, { orgId }),
    { method: 'POST', body: input, token },
  );
}

export function getInventoryAlerts(token: string, orgId: string) {
  return consoleApiRequest<InventoryAlert[]>(
    withParams(API_ENDPOINTS.organizations.inventoryAlerts, { orgId }),
    { token },
  );
}

export function recordInventoryMovement(
  token: string,
  orgId: string,
  itemId: string,
  input: { kind: InventoryMovementKind; quantityDelta: number; reference: string },
) {
  return consoleApiRequest<InventoryMovement>(
    withParams(API_ENDPOINTS.organizations.inventoryMovements, { orgId, itemId }),
    { method: 'POST', body: input, token },
  );
}

// --- services & bookings (org-commerce) ---

export interface CreateServiceInput {
  readonly name: string;
  readonly priceNgn: number;
  readonly category?: string;
  readonly description?: string;
  readonly branchId?: string;
  readonly durationMinutes?: number;
}

export function listServices(token: string, orgId: string) {
  return consoleApiRequest<ServiceListing[]>(
    withParams(API_ENDPOINTS.organizations.services, { orgId }),
    { token },
  );
}

export function createService(token: string, orgId: string, input: CreateServiceInput) {
  return consoleApiRequest<ServiceListing>(
    withParams(API_ENDPOINTS.organizations.services, { orgId }),
    { method: 'POST', body: input, token },
  );
}

export function updateService(
  token: string,
  orgId: string,
  serviceId: string,
  input: Partial<CreateServiceInput> & { active?: boolean },
) {
  return consoleApiRequest<ServiceListing>(
    withParams(API_ENDPOINTS.organizations.service, { orgId, serviceId }),
    { method: 'POST', body: input, token },
  );
}

export function listBookings(token: string, orgId: string) {
  return consoleApiRequest<OrgBooking[]>(
    withParams(API_ENDPOINTS.organizations.bookings, { orgId }),
    { token },
  );
}

export function updateBookingStatus(
  token: string,
  orgId: string,
  bookingId: string,
  status: OrgBookingStatus,
  paymentReference?: string,
) {
  return consoleApiRequest<OrgBooking>(
    withParams(API_ENDPOINTS.organizations.bookingStatus, { orgId, bookingId }),
    { method: 'POST', body: { status, paymentReference }, token },
  );
}

export function getSalesSummary(token: string, orgId: string, start?: string, end?: string) {
  const query = new URLSearchParams();
  if (start) query.set('start', start);
  if (end) query.set('end', end);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return consoleApiRequest<OrgSalesSummary>(
    `${withParams(API_ENDPOINTS.organizations.sales, { orgId })}${suffix}`,
    { token },
  );
}

// --- content licensing (institution as licensee) ---

// Browse the public catalog of rights-cleared listings available to license.
export function browseLicenseCatalog(token: string) {
  return consoleApiRequest<LicenseListing[]>(API_ENDPOINTS.contentLicenses.catalog, { token });
}

// Purchase a license: opens payment over the escrow rails (org's owner pays).
export function purchaseLicense(
  token: string,
  listingId: string,
  input: { organizationId: string; reference: string },
) {
  return consoleApiRequest<{ agreement: LicenseAgreement; checkout: unknown }>(
    withParams(API_ENDPOINTS.contentLicenses.purchase, { listingId }),
    { method: 'POST', body: input, token },
  );
}

// The org's licenses (reconciled against escrow status server-side).
export function listLicenseAgreements(token: string, organizationId: string) {
  return consoleApiRequest<LicenseAgreement[]>(
    `${API_ENDPOINTS.contentLicenses.agreements}?organizationId=${encodeURIComponent(organizationId)}`,
    { token },
  );
}

// --- pharmacy prescriptions (institution as dispensing pharmacy) ---

export interface PrescriptionItemDto {
  readonly medicineName: string;
  readonly dosage?: string;
  readonly frequency?: string;
  readonly duration?: string;
  readonly quantity?: number;
  readonly instructions?: string;
}

// Mirrors ConsultationPrescription (consultation.service.ts) — the fields the
// pharmacy queue actually needs to display and act on.
export interface PharmacyPrescriptionDto {
  readonly id: string;
  readonly consultationId: string;
  readonly patientId: string;
  readonly prescribingProviderId?: string;
  readonly pharmacyId?: string;
  readonly status: string;
  readonly items: readonly PrescriptionItemDto[];
  readonly dosage?: string;
  readonly route?: string;
  readonly duration?: string;
  readonly diagnosis?: string;
  readonly notes?: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

// Every prescription sent to this pharmacy organization (any status).
export function listPharmacyPrescriptions(token: string, organizationId: string) {
  return consoleApiRequest<PharmacyPrescriptionDto[]>(
    `${API_ENDPOINTS.consultations.pharmacyPrescriptions}?organizationId=${encodeURIComponent(organizationId)}`,
    { token },
  );
}

// Mark a prescription fulfilled. Valid from sent_to_pharmacy or issued.
export function dispensePrescription(token: string, prescriptionId: string) {
  return consoleApiRequest<PharmacyPrescriptionDto>(
    withParams(API_ENDPOINTS.consultations.dispensePrescription, { prescriptionId }),
    { method: 'POST', body: {}, token },
  );
}

// --- clinic prescription routing (institution as prescribing clinic) ---

// Every prescription written by a clinician who belongs to this clinic org, in
// any status. The upstream half of dispensing: a clinic routes from here, the
// pharmacy dispenses from its own queue.
export function listClinicPrescriptions(token: string, organizationId: string) {
  return consoleApiRequest<PharmacyPrescriptionDto[]>(
    `${API_ENDPOINTS.consultations.clinicPrescriptions}?organizationId=${encodeURIComponent(organizationId)}`,
    { token },
  );
}

// Route a prescription to a pharmacy organization. `providerOrganizationId` is
// the clinic acting on its clinician's behalf; the backend verifies the
// prescription was written by one of that clinic's members.
export function sendPrescriptionToPharmacy(
  token: string,
  prescriptionId: string,
  input: { pharmacyId: string; providerOrganizationId: string; reason?: string },
) {
  return consoleApiRequest<PharmacyPrescriptionDto>(
    withParams(API_ENDPOINTS.consultations.sendPrescriptionToPharmacy, { prescriptionId }),
    { method: 'POST', body: input, token },
  );
}

// --- assistant ("Ask LifeNest" / setup copilot) ---

// Mirrors the backend AssistantReply shape (assistant.service.ts). The console
// only ever calls it with the `institution_console` context.
export type ConsoleAssistantContext = 'institution_console' | 'general';

export interface AssistantSuggestedAction {
  readonly label: string;
  readonly route?: string;
}

export interface AssistantReply {
  readonly reply: string;
  readonly usedTools: readonly string[];
  readonly disclaimers: readonly string[];
  readonly suggestedActions: readonly AssistantSuggestedAction[];
}

export function askAssistant(
  token: string,
  message: string,
  context: ConsoleAssistantContext = 'institution_console',
) {
  return consoleApiRequest<AssistantReply>(API_ENDPOINTS.assistant.message, {
    method: 'POST',
    body: { context, message },
    token,
  });
}

// Substitute `:param` path segments. Throws if a required param is missing so a
// malformed URL never silently reaches the API.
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
    return 'Your console session is invalid or expired.';
  }
  if (status === 403) {
    return 'You do not have access to this organization resource.';
  }
  return `Console API request failed with ${status}`;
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
