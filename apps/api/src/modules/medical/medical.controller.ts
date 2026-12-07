import { BadRequestException, Body, Controller, ForbiddenException, Get, Optional, Param, Post, Query } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canAdministerPlatform } from '../../common/auth/roles';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuditService } from '../audit/audit.service';
import { PilotFreezeCheck } from '../healthcare-marketplace-ops/healthcare-pilot-freeze.decorator';
import { HospitalDirectoryService, HospitalVerificationState } from '../hospital-directory/hospital-directory.service';
import type { LabDirectoryRecord } from '../lab-directory/lab-directory.service';
import { LabDirectoryService, LabVerificationState } from '../lab-directory/lab-directory.service';
import type { PharmacyVerificationRecord } from '../pharmacy-verification/pharmacy-verification.service';
import { PharmacyVerificationService, PharmacyVerificationState } from '../pharmacy-verification/pharmacy-verification.service';
import type { ProfessionalMarketplaceProfileInput } from '../professionals/healthcare-marketplace.types';
import type { ProfessionalRecord } from '../professionals/professional.service';
import { ProfessionalService, ProfessionalVerificationState } from '../professionals/professional.service';
import type { SearchFilters, SearchRankingContext } from '../search/search.service';
import { RealtimeEventService } from '../realtime';
import { type MedicalProviderDiscoveryContext, MedicalSearchService } from './medical-search.service';

@Controller('medical')
export class MedicalController {
  constructor(
    private readonly hospitals: HospitalDirectoryService,
    private readonly labs: LabDirectoryService,
    private readonly pharmacies: PharmacyVerificationService,
    private readonly professionals: ProfessionalService,
    private readonly medicalSearch: MedicalSearchService,
    private readonly audit?: AuditService,
    @Optional() private readonly realtime?: RealtimeEventService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  @Get('search-documents')
  @PilotFreezeCheck('disable_discovery')
  listApprovedMedicalSearchDocuments() {
    return this.medicalSearch.listApprovedSearchDocuments();
  }

  @Roles('admin')
  @Post('search-documents/index')
  async indexApprovedMedicalSearchDocuments(@CurrentUser() currentUser?: RequestUser) {
    const result = this.medicalSearch.indexApprovedSearchDocuments();
    await this.medicalSearch.flushSearchIndex();
    this.auditMedicalAction('medical.search_documents.indexed', currentUser, 'medical_search', 'approved', {
      indexedCount: Array.isArray(result) ? result.length : undefined,
    });
    return result;
  }

  @Get('search-documents/search')
  @PilotFreezeCheck('disable_discovery')
  searchApprovedMedicalDocuments(
    @Query('q') query = '',
    @Query('source') source?: string,
    @Query('reportId') reportId?: string,
    @Query('district') district?: string,
    @Query('type') type?: string,
    @Query('language') language?: string,
    @Query('providerCategory') providerCategory?: string,
    @Query('specialization') specialization?: string,
    @Query('mode') mode?: string,
    @Query('deliveryType') deliveryType?: string,
    @Query('homeVisit') homeVisit?: string,
    @Query('remote') remote?: string,
    @Query('emergency') emergency?: string,
    @Query('sameDay') sameDay?: string,
    @Query('priceMin') priceMin?: string,
    @Query('priceMax') priceMax?: string,
    @Query('escrowPreference') escrowPreference?: string,
    @Query('trustBadge') trustBadge?: string,
    @Query('equipment') equipment?: string,
    @Query('lat') latitude?: string,
    @Query('lng') longitude?: string,
    @Query('radiusKm') radiusKm?: string,
    @Query('radius') radius?: string,
  ) {
    const legacyGeo = this.legacyReportProviderGeoArguments(
      source,
      reportId,
      language,
      providerCategory,
      specialization,
      mode,
      latitude,
      longitude,
    );
    if (legacyGeo) {
      latitude = legacyGeo.latitude;
      longitude = legacyGeo.longitude;
      radiusKm = legacyGeo.radiusKm;
      radius = legacyGeo.radius;
      language = undefined;
      providerCategory = undefined;
      specialization = undefined;
      mode = undefined;
    }

    const ranking = this.geoRankingFromQuery(latitude, longitude, radiusKm ?? radius);
    const filters: SearchFilters = {
      district,
      type: this.medicalSearchType(type),
      language: this.trimmedQueryValue(language),
      providerCategory: this.trimmedQueryValue(providerCategory),
      specialization: this.trimmedQueryValue(specialization),
      mode: this.trimmedQueryValue(mode),
      deliveryType: this.trimmedQueryValue(deliveryType),
      homeVisit: this.queryBoolean(homeVisit),
      remote: this.queryBoolean(remote),
      emergency: this.queryBoolean(emergency),
      sameDay: this.queryBoolean(sameDay),
      priceMin: this.finiteNumber(priceMin),
      priceMax: this.finiteNumber(priceMax),
      escrowPreference: this.trimmedQueryValue(escrowPreference),
      trustBadge: this.trimmedQueryValue(trustBadge),
      equipment: this.trimmedQueryValue(equipment),
    };

    if (this.isReportInterpretationProviderDiscovery(source, reportId)) {
      return this.medicalSearch.searchApprovedProviderDocuments(
        query,
        filters,
        ranking,
        this.providerDiscoveryContext(
          source,
          reportId,
          district,
          latitude,
          longitude,
          radiusKm ?? radius,
        ),
      );
    }

    return this.medicalSearch.searchApprovedDocuments(
      query,
      filters,
      ranking,
    );
  }

  @Get('provider-taxonomy')
  providerTaxonomy() {
    return this.professionals.healthcareMarketplaceTaxonomy();
  }

  @Get('hospitals')
  @PilotFreezeCheck('hide_providers')
  listHospitals(
    @CurrentUser() currentUser?: RequestUser,
    @Query('status') status?: HospitalVerificationState,
  ) {
    return this.hospitals.listHospitals(this.canReview(currentUser) ? status : 'approved');
  }

  @Get('hospitals/services')
  @PilotFreezeCheck('hide_providers')
  listHospitalServices() {
    return this.hospitals.listHospitalServices();
  }

  @Post('hospitals')
  @PilotFreezeCheck('disable_new_onboarding')
  registerHospital(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.hospitals.registerHospital(body);
    this.auditMedicalAction('medical.hospital.registered', currentUser, 'hospital', result.id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Get('hospitals/:id')
  @PilotFreezeCheck('hide_providers')
  getHospital(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    return this.toPublicHospital(this.hospitals.getHospital(id), currentUser);
  }

  @Roles('admin')
  @Post('hospitals/:id/review')
  reviewHospital(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const result = this.hospitals.beginHospitalReview(id);
    this.auditMedicalAction('medical.hospital.in_review', currentUser, 'hospital', id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Roles('admin')
  @Post('hospitals/:id/approve')
  approveHospital(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const result = this.hospitals.approveHospital(id);
    this.auditMedicalAction('medical.hospital.approved', currentUser, 'hospital', id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Roles('admin')
  @Post('hospitals/:id/reject')
  rejectHospital(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const result = this.hospitals.rejectHospital(id);
    this.auditMedicalAction('medical.hospital.rejected', currentUser, 'hospital', id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Roles('admin')
  @Post('hospitals/:id/suspend')
  suspendHospital(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const result = this.hospitals.suspendHospital(id);
    this.auditMedicalAction('medical.hospital.suspended', currentUser, 'hospital', id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Get('laboratories')
  @PilotFreezeCheck('hide_providers')
  listLabs(
    @CurrentUser() currentUser?: RequestUser,
    @Query('status') status?: LabVerificationState,
  ) {
    return this.labs.listLabs(this.canReview(currentUser) ? status : 'approved');
  }

  @Get('laboratories/tests')
  listAvailableTests() {
    return this.labs.availableTests();
  }

  @Post('laboratories')
  @PilotFreezeCheck('disable_new_onboarding')
  registerLab(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.labs.registerLab(body);
    this.auditMedicalAction('medical.laboratory.registered', currentUser, 'laboratory', result.id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Get('laboratories/:id')
  @PilotFreezeCheck('hide_providers')
  getLab(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    return this.toPublicLab(this.labs.getLab(id), currentUser);
  }

  @Roles('admin')
  @Post('laboratories/:id/review')
  reviewLab(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const result = this.labs.beginLabReview(id);
    this.auditMedicalAction('medical.laboratory.in_review', currentUser, 'laboratory', id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Roles('admin')
  @Post('laboratories/:id/approve')
  approveLab(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const result = this.labs.approveLab(id);
    this.auditMedicalAction('medical.laboratory.approved', currentUser, 'laboratory', id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Roles('admin')
  @Post('laboratories/:id/reject')
  rejectLab(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const result = this.labs.rejectLab(id);
    this.auditMedicalAction('medical.laboratory.rejected', currentUser, 'laboratory', id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Roles('admin')
  @Post('laboratories/:id/suspend')
  suspendLab(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const result = this.labs.suspendLab(id);
    this.auditMedicalAction('medical.laboratory.suspended', currentUser, 'laboratory', id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Get('pharmacies/verifications')
  @PilotFreezeCheck('hide_pharmacies')
  listPharmacyVerifications(
    @CurrentUser() currentUser?: RequestUser,
    @Query('status') status?: PharmacyVerificationState,
  ) {
    const records = this.canReview(currentUser)
      ? this.pharmacies.listPharmacyVerifications(status)
      : this.pharmacies.listDiscoveryEligiblePharmacyVerifications();
    return this.canReview(currentUser)
      ? records
      : records.map((record) => this.toPublicPharmacyVerification(record));
  }

  @Post('pharmacies/verifications')
  @PilotFreezeCheck('disable_new_onboarding')
  async submitPharmacy(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const pharmacyId = typeof body?.pharmacyId === 'string' ? body.pharmacyId.trim() : '';
    if (!pharmacyId) {
      throw new BadRequestException('pharmacyId must be the ID of your pharmacy storefront');
    }
    if (!this.prisma) throw new BadRequestException('Pharmacy storefront verification is unavailable');
    const storefront = await this.prisma.storefront.findUnique({
      where: { id: pharmacyId },
      select: { ownerId: true, metadata: true },
    });
    const storefrontMetadata = storefront?.metadata && typeof storefront.metadata === 'object'
      ? storefront.metadata : {};
    if (!currentUser?.id || !storefront || storefront.ownerId !== currentUser.id ||
        storefrontMetadata.type !== 'pharmacy') {
      throw new ForbiddenException('You can only submit verification for a pharmacy storefront you own');
    }
    const result = this.pharmacies.submitPharmacy({ ...body, pharmacyId, submittedBy: currentUser.id });
    await this.pharmacies.persistDurably(result);
    this.auditMedicalAction('medical.pharmacy.submitted', currentUser, 'pharmacy_verification', result.id, {
      status: result.status,
      submittedBy: result.submittedBy,
    });
    return this.toPublicPharmacyVerification(result);
  }

  @Roles('admin')
  @Post('pharmacies/verifications/:id/review')
  async reviewPharmacy(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.pharmacies.beginReview(id, this.reviewBody(body, currentUser));
    await this.pharmacies.persistDurably(result);
    this.auditMedicalAction('medical.pharmacy.in_review', currentUser, 'pharmacy_verification', id, {
      status: result.status,
      notePresent: Boolean(body?.note),
    });
    return result;
  }

  @Roles('admin')
  @Post('pharmacies/verifications/:id/approve')
  async approvePharmacy(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.pharmacies.approve(id, this.reviewBody(body, currentUser));
    await this.pharmacies.persistDurably(result);
    this.auditMedicalAction('medical.pharmacy.approved', currentUser, 'pharmacy_verification', id, {
      status: result.status,
      notePresent: Boolean(body?.note),
      expiresAt: result.expiresAt,
      discoveryEligible: result.discoveryEligible,
    });
    return result;
  }

  @Get('pharmacies/verifications/:id')
  @PilotFreezeCheck('hide_pharmacies')
  getPharmacyVerification(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const record = this.pharmacies.getPharmacyVerification(id);
    if (!record) {
      return undefined;
    }

    return this.canReview(currentUser) || record?.submittedBy === currentUser?.id
      ? record
      : this.pharmacies.isDiscoveryEligible(record)
        ? this.toPublicPharmacyVerification(record)
        : undefined;
  }

  @Roles('admin')
  @Post('pharmacies/verifications/:id/reject')
  async rejectPharmacy(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.pharmacies.reject(id, this.reviewBody(body, currentUser));
    await this.pharmacies.persistDurably(result);
    this.auditMedicalAction('medical.pharmacy.rejected', currentUser, 'pharmacy_verification', id, {
      status: result.status,
      notePresent: Boolean(body?.note),
    });
    return result;
  }

  @Roles('admin')
  @Post('pharmacies/verifications/:id/suspend')
  async suspendPharmacy(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.pharmacies.suspend(id, this.reviewBody(body, currentUser));
    await this.pharmacies.persistDurably(result);
    this.auditMedicalAction('medical.pharmacy.suspended', currentUser, 'pharmacy_verification', id, {
      status: result.status,
      notePresent: Boolean(body?.note),
      invalidatedAt: result.invalidatedAt,
    });
    return result;
  }

  @Roles('admin')
  @Post('pharmacies/verifications/:id/revoke')
  async revokePharmacy(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.pharmacies.revoke(id, this.reviewBody(body, currentUser));
    await this.pharmacies.persistDurably(result);
    this.auditMedicalAction('medical.pharmacy.revoked', currentUser, 'pharmacy_verification', id, {
      status: result.status,
      notePresent: Boolean(body?.note),
      invalidatedAt: result.invalidatedAt,
    });
    return result;
  }

  @Roles('admin')
  @Post('pharmacies/verifications/:id/expire')
  async expirePharmacy(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.pharmacies.expire(id, this.reviewBody(body, currentUser));
    await this.pharmacies.persistDurably(result);
    this.auditMedicalAction('medical.pharmacy.expired', currentUser, 'pharmacy_verification', id, {
      status: result.status,
      invalidatedAt: result.invalidatedAt,
    });
    return result;
  }

  @Post('pharmacies/verifications/:id/resubmit')
  @PilotFreezeCheck('disable_new_onboarding')
  async resubmitPharmacy(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const record = this.pharmacies.getPharmacyVerification(id);
    this.assertCanManageOwnedRecord(record?.submittedBy, currentUser);
    if (!this.canReview(currentUser)) {
      // Ownership must still match the live pharmacy storefront, not only the original submitter id.
      await this.assertOwnsPharmacyStorefront(record?.pharmacyId, currentUser);
    }
    const result = this.pharmacies.resubmit(id, body);
    await this.pharmacies.persistDurably(result);
    this.auditMedicalAction('medical.pharmacy.resubmitted', currentUser, 'pharmacy_verification', id, {
      status: result.status,
      submittedBy: result.submittedBy,
    });
    return this.toPublicPharmacyVerification(result);
  }

  @Get('professionals')
  @PilotFreezeCheck('hide_providers')
  listProfessionals(
    @CurrentUser() currentUser?: RequestUser,
    @Query('status') status?: ProfessionalVerificationState,
  ) {
    const records = this.professionals.listProfessionals(
      this.canReview(currentUser) ? status : 'approved',
    );
    return this.canReview(currentUser)
      ? records
      : records
          .map((record) => this.publiclyVisibleProfessional(record))
          .filter((record): record is NonNullable<typeof record> => Boolean(record));
  }

  @Post('professionals/:role')
  @PilotFreezeCheck('disable_new_onboarding')
  async onboardProfessional(
    @Param('role') role: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const result = await this.professionals.onboardProfessional(role, { ...body, userId: currentUser?.id });
    this.auditMedicalAction('medical.professional.onboarded', currentUser, 'professional', result.id, {
      role: result.role,
      status: result.verificationStatus,
      district: result.district,
    });
    return result;
  }

  @Get('professionals/:id/profile')
  @PilotFreezeCheck('hide_providers')
  getProfessionalProfile(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const professional = this.professionals.getProfessional(id);
    const canViewPrivate = this.canReview(currentUser) || professional?.userId === currentUser?.id;
    const visibleRecord = canViewPrivate
      ? professional
      : this.publiclyVisibleProfessional(professional);

    return visibleRecord
      ? {
          id: visibleRecord.id,
          ...(canViewPrivate && professional ? { userId: professional.userId } : {}),
          displayName: visibleRecord.displayName,
          role: visibleRecord.role,
          specialties: visibleRecord.specialties,
          languages: visibleRecord.languages,
          district: visibleRecord.district,
          rating: visibleRecord.rating,
          verificationStatus: visibleRecord.verificationStatus,
          marketplaceProfile: canViewPrivate
            ? visibleRecord.marketplaceProfile
            : this.toPublicMarketplaceProfile(visibleRecord.marketplaceProfile),
        }
      : undefined;
  }

  @Post('professionals/:id/profile')
  updateProfessionalProfile(
    @Param('id') id: string,
    @Body() body: ProfessionalMarketplaceProfileInput & Record<string, unknown>,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertCanManageProfessional(id, currentUser);
    const result = this.professionals.updateProfessionalProfile(id, body);
    this.auditMedicalAction('medical.professional.profile_updated', currentUser, 'professional', id, {
      status: result.verificationStatus,
      profileUpdated: true,
    });
    return result;
  }

  @Get('professionals/:id')
  @PilotFreezeCheck('hide_providers')
  getProfessional(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const professional = this.professionals.getProfessional(id);
    return this.canReview(currentUser) || professional?.userId === currentUser?.id
      ? professional
      : this.publiclyVisibleProfessional(professional);
  }

  @Roles('admin')
  @Post('professionals/:id/review')
  reviewProfessional(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.professionals.beginVerificationReview(id, body);
    this.auditMedicalAction('medical.professional.in_review', currentUser, 'professional', id, {
      status: result.verificationStatus,
      notePresent: Boolean(body?.note),
    });
    return result;
  }

  @Roles('admin')
  @Post('professionals/:id/approve')
  approveProfessional(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.professionals.approveProfessional(id, body);
    this.auditMedicalAction('medical.professional.approved', currentUser, 'professional', id, {
      status: result.verificationStatus,
      notePresent: Boolean(body?.note),
    });
    return result;
  }

  @Roles('admin')
  @Post('professionals/:id/reject')
  rejectProfessional(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.professionals.rejectProfessional(id, body);
    this.auditMedicalAction('medical.professional.rejected', currentUser, 'professional', id, {
      status: result.verificationStatus,
      notePresent: Boolean(body?.note),
    });
    return result;
  }

  @Roles('admin')
  @Post('professionals/:id/suspend')
  suspendProfessional(@Param('id') id: string, @Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    const result = this.professionals.suspendProfessional(id, body);
    this.auditMedicalAction('medical.professional.suspended', currentUser, 'professional', id, {
      status: result.verificationStatus,
      notePresent: Boolean(body?.note),
    });
    return result;
  }

  @Post('professionals/:id/resubmit')
  @PilotFreezeCheck('disable_new_onboarding')
  resubmitProfessional(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertCanManageProfessional(id, currentUser);
    const result = this.professionals.resubmitProfessional(id, body);
    this.auditMedicalAction('medical.professional.resubmitted', currentUser, 'professional', id, {
      status: result.verificationStatus,
    });
    return result;
  }

  @Get('professionals/:id/availability')
  @PilotFreezeCheck('hide_providers')
  listProfessionalAvailability(@Param('id') id: string) {
    return this.professionals.listAvailabilitySchedule(id);
  }

  @Post('professionals/:id/availability')
  publishProfessionalAvailability(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertCanManageProfessional(id, currentUser);
    const result = this.professionals.publishAvailability(id, body);
    this.auditMedicalAction('medical.professional.availability_published', currentUser, 'professional', id, {
      windowCount: Array.isArray(body?.windows) ? body.windows.length : undefined,
    });
    this.publishProviderMarketplaceRealtime('provider_marketplace:availability.published', id, result, currentUser);
    return result;
  }

  @Post('professionals/:id/availability/replace')
  replaceProfessionalAvailability(
    @Param('id') id: string,
    @Body('windows') windows: any[] = [],
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertCanManageProfessional(id, currentUser);
    const result = this.professionals.replaceAvailabilitySchedule(id, windows);
    this.auditMedicalAction('medical.professional.availability_replaced', currentUser, 'professional', id, {
      windowCount: windows.length,
    });
    this.publishProviderMarketplaceRealtime('provider_marketplace:availability.replaced', id, result, currentUser);
    return result;
  }

  @Post('professionals/:id/availability/:windowId/remove')
  removeProfessionalAvailability(
    @Param('id') id: string,
    @Param('windowId') windowId: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    this.assertCanManageProfessional(id, currentUser);
    const result = this.professionals.removeAvailabilityWindow(id, windowId);
    this.auditMedicalAction('medical.professional.availability_removed', currentUser, 'professional', id, {
      windowId,
      removed: Boolean(result),
    });
    this.publishProviderMarketplaceRealtime('provider_marketplace:availability.removed', id, {
      windowId,
      removed: Boolean(result),
      availability: result,
    }, currentUser);
    return result;
  }

  @Get('professionals/:id/availability/slots')
  @PilotFreezeCheck('hide_providers')
  listProfessionalAvailabilitySlots(@Param('id') id: string, @Query() query: any) {
    return this.professionals.listAvailabilitySlots(id, {
      ...query,
      durationMinutes: query.durationMinutes ? Number(query.durationMinutes) : undefined,
    });
  }

  private auditMedicalAction(
    action: string,
    currentUser: RequestUser | undefined,
    entityType: string,
    entityId: string,
    metadata: Record<string, unknown> = {},
  ) {
    this.audit?.log({
      actorId: currentUser?.id,
      action,
      entityType,
      entityId,
      metadata: {
        actorRole: currentUser?.role,
        ...metadata,
      },
    });
  }

  private publishProviderMarketplaceRealtime(
    event: string,
    professionalId: string,
    result: unknown,
    currentUser?: RequestUser,
  ): void {
    try {
      this.realtime?.publish({
        domain: 'provider_marketplace',
        event,
        userIds: [currentUser?.id, professionalId].filter((id): id is string => Boolean(id)),
        aggregateType: 'professional',
        aggregateId: professionalId,
        idempotencyKey: `${event}:${professionalId}:${Date.now()}`,
        correlationId: currentUser?.sessionId || currentUser?.id,
        payload: {
          professionalId,
          result: result && typeof result === 'object' ? result as Record<string, unknown> : { value: result },
        },
      });
    } catch {
      // Provider REST schedule remains authoritative if realtime invalidation fails.
    }
  }

  private medicalSearchType(type?: string): SearchFilters['type'] | undefined {
    const normalizedType = (type || '').toLowerCase();

    switch (normalizedType) {
      case 'professional':
      case 'hospital':
      case 'laboratory':
      case 'storefront':
        return normalizedType as SearchFilters['type'];
      case 'pharmacy':
      case 'pharmacies':
        return 'storefront';
      default:
        return undefined;
    }
  }

  private geoRankingFromQuery(latitude?: string, longitude?: string, radiusKm?: string): SearchRankingContext {
    const lat = Number(latitude);
    const lng = Number(longitude);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return {};
    }

    return {
      geo: {
        origin: { latitude: lat, longitude: lng },
        radiusKm: Number.isFinite(Number(radiusKm)) ? Number(radiusKm) : undefined,
      },
    };
  }

  private legacyReportProviderGeoArguments(
    source?: string,
    reportId?: string,
    legacyLatitude?: string,
    legacyLongitude?: string,
    legacyRadiusKm?: string,
    legacyRadius?: string,
    latitude?: string,
    longitude?: string,
  ) {
    if (
      !this.isReportInterpretationProviderDiscovery(source, reportId) ||
      latitude !== undefined ||
      longitude !== undefined ||
      this.finiteNumber(legacyLatitude) === undefined ||
      this.finiteNumber(legacyLongitude) === undefined
    ) {
      return undefined;
    }

    return {
      latitude: legacyLatitude,
      longitude: legacyLongitude,
      radiusKm: legacyRadiusKm,
      radius: legacyRadius,
    };
  }

  private isReportInterpretationProviderDiscovery(source?: string, reportId?: string) {
    return (
      this.trimmedQueryValue(source) === 'report_interpretation' &&
      Boolean(this.trimmedQueryValue(reportId))
    );
  }

  private providerDiscoveryContext(
    source?: string,
    reportId?: string,
    district?: string,
    latitude?: string,
    longitude?: string,
    radiusKm?: string,
  ): MedicalProviderDiscoveryContext {
    const context: MedicalProviderDiscoveryContext = {};
    const normalizedSource = this.trimmedQueryValue(source);
    const normalizedReportId = this.trimmedQueryValue(reportId);
    const normalizedDistrict = this.trimmedQueryValue(district);
    const lat = this.finiteNumber(latitude);
    const lng = this.finiteNumber(longitude);
    const radius = this.finiteNumber(radiusKm);

    if (normalizedSource) {
      context.source = normalizedSource;
    }
    if (normalizedReportId) {
      context.reportId = normalizedReportId;
    }
    if (normalizedDistrict) {
      context.district = normalizedDistrict;
    }
    if (lat !== undefined) {
      context.lat = lat;
    }
    if (lng !== undefined) {
      context.lng = lng;
    }
    if (radius !== undefined) {
      context.radiusKm = radius;
    }

    return context;
  }

  private finiteNumber(value?: string) {
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
  }

  private queryBoolean(value?: string) {
    if (value === undefined) {
      return undefined;
    }

    return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
  }

  private trimmedQueryValue(value?: string) {
    const trimmed = value?.trim();
    return trimmed ? trimmed.slice(0, 160) : undefined;
  }

  private canReview(currentUser?: RequestUser): boolean {
    return canAdministerPlatform(currentUser?.role);
  }

  private assertCanManageOwnedRecord(ownerId: string | undefined, currentUser?: RequestUser) {
    if (this.canReview(currentUser) || (ownerId && ownerId === currentUser?.id)) {
      return;
    }

    throw new ForbiddenException('You do not have access to this medical resource.');
  }

  private async assertOwnsPharmacyStorefront(pharmacyId: string | undefined, currentUser?: RequestUser) {
    const id = typeof pharmacyId === 'string' ? pharmacyId.trim() : '';
    if (!id || !currentUser?.id) {
      throw new ForbiddenException('You can only manage verification for a pharmacy storefront you own');
    }
    if (!this.prisma) {
      throw new BadRequestException('Pharmacy storefront verification is unavailable');
    }
    const storefront = await this.prisma.storefront.findUnique({
      where: { id },
      select: { ownerId: true, metadata: true },
    });
    const storefrontMetadata = storefront?.metadata && typeof storefront.metadata === 'object'
      ? storefront.metadata
      : {};
    if (!storefront || storefront.ownerId !== currentUser.id || storefrontMetadata.type !== 'pharmacy') {
      throw new ForbiddenException('You can only manage verification for a pharmacy storefront you own');
    }
  }

  private assertCanManageProfessional(professionalId: string, currentUser?: RequestUser) {
    const professional = this.professionals.getProfessional(professionalId);
    this.assertCanManageOwnedRecord(professional?.userId, currentUser);
  }

  private reviewBody(body: any, currentUser?: RequestUser) {
    if (typeof body === 'string') {
      return { note: body, reviewerId: currentUser?.id };
    }

    return {
      ...(body || {}),
      reviewerId: body?.reviewerId || currentUser?.id,
    };
  }

  private publiclyVisibleProfessional(professional?: ProfessionalRecord) {
    if (
      !professional ||
      !this.professionals.isDiscoveryEligibleProfessional(professional)
    ) {
      return undefined;
    }

    return this.toPublicProfessional(professional);
  }

  private toPublicProfessional(professional?: ProfessionalRecord) {
    if (!professional) {
      return professional;
    }

    const {
      licenseNumber,
      evidence,
      reviewNotes,
      rejectionReason,
      suspensionReason,
      verifiedBy,
      suspendedBy,
      trustLineage,
      userId,
      ...safeProfessional
    } = professional;
    void licenseNumber;
    void evidence;
    void reviewNotes;
    void rejectionReason;
    void suspensionReason;
    void verifiedBy;
    void suspendedBy;
    void trustLineage;
    void userId;
    return {
      ...safeProfessional,
      marketplaceProfile: this.toPublicMarketplaceProfile(safeProfessional.marketplaceProfile),
    };
  }

  private toPublicMarketplaceProfile(
    profile: ProfessionalRecord['marketplaceProfile'],
  ): ProfessionalRecord['marketplaceProfile'] {
    return Object.freeze({
      ...profile,
      qualifications: Object.freeze(
        profile.qualifications.map((qualification) =>
          Object.freeze({
            ...qualification,
          }),
        ),
      ),
      credentials: Object.freeze(
        profile.credentials.map((credential) =>
          Object.freeze({
            ...credential,
            documentIds: Object.freeze([]),
          }),
        ),
      ),
      certifications: Object.freeze(
        profile.certifications.map((credential) =>
          Object.freeze({
            ...credential,
            documentIds: Object.freeze([]),
          }),
        ),
      ),
      trustBadges: Object.freeze(
        profile.trustBadges.map((badge) =>
          Object.freeze({
            ...badge,
            sourceCredentialIds: Object.freeze([]),
          }),
        ),
      ),
      safetyReview: Object.freeze({
        moderationSafe: profile.safetyReview.moderationSafe,
        reviewRequired: profile.safetyReview.reviewRequired,
        reviewGate: profile.safetyReview.reviewGate,
        signalCodes: Object.freeze([...profile.safetyReview.signalCodes]),
        publicGuidance: profile.safetyReview.publicGuidance,
        signals: Object.freeze([]),
      }),
    });
  }

  private toPublicPharmacyVerification(record?: PharmacyVerificationRecord) {
    if (!record) {
      return record;
    }

    const {
      submittedBy,
      premisesLicense,
      superintendentPharmacistLicense,
      nafdacRegistrationNumbers,
      regulatorEvidence,
      verificationEvidence,
      verifiedBy,
      suspendedBy,
      revokedBy,
      reviewHistory,
      escalationHistory,
      notes,
      ...safeRecord
    } = record;
    void submittedBy;
    void premisesLicense;
    void superintendentPharmacistLicense;
    void nafdacRegistrationNumbers;
    void regulatorEvidence;
    void verificationEvidence;
    void verifiedBy;
    void suspendedBy;
    void revokedBy;
    void reviewHistory;
    void escalationHistory;
    void notes;
    return safeRecord;
  }

  private toPublicHospital(hospital: ReturnType<HospitalDirectoryService['getHospital']>, currentUser?: RequestUser) {
    if (this.canReview(currentUser)) {
      return hospital;
    }

    return hospital?.verificationStatus === 'approved' ? hospital : undefined;
  }

  private toPublicLab(lab: LabDirectoryRecord | undefined, currentUser?: RequestUser) {
    if (this.canReview(currentUser)) {
      return lab;
    }

    return lab?.verificationStatus === 'approved' ? lab : undefined;
  }
}
