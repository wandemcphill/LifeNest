import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/storage/storage.dart';

class HealthcareProviderMarketplaceRepository {
  const HealthcareProviderMarketplaceRepository(
    this._apiClient, {
    StorageRepository? storageRepository,
  }) : _storageRepository = storageRepository;

  final ApiClient _apiClient;
  final StorageRepository? _storageRepository;

  StorageRepository get _storageRepositoryOrDefault =>
      _storageRepository ?? StorageRepository(_apiClient);

  Future<HealthcareProviderMarketplaceSnapshot> loadWorkspace(
    String professionalId, {
    HealthcareProviderAvailabilitySlotQuery slotQuery =
        const HealthcareProviderAvailabilitySlotQuery(),
  }) async {
    final responses = await Future.wait<Object>([
      fetchProviderTaxonomy(),
      fetchProfile(professionalId),
      fetchAvailability(professionalId),
      fetchAvailabilitySlots(professionalId, slotQuery),
    ]);

    return HealthcareProviderMarketplaceSnapshot(
      taxonomy: responses[0] as HealthcareProviderTaxonomy,
      profile: responses[1] as HealthcareProviderProfile,
      availabilityWindows:
          responses[2] as List<HealthcareProviderAvailabilityWindow>,
      availabilitySlots:
          responses[3] as List<HealthcareProviderAvailabilitySlot>,
    );
  }

  Future<HealthcareProviderTaxonomy> fetchProviderTaxonomy() async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.medicalProviderTaxonomy,
    );

    return HealthcareProviderTaxonomy.fromJson(ApiJson.map(response.body));
  }

  Future<HealthcareProviderProfile> fetchProfile(String professionalId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.medicalProfessionalProfile(professionalId),
    );

    return HealthcareProviderProfile.fromJson(ApiJson.map(response.body));
  }

  Future<HealthcareProviderProfile> updateProfile(
    String professionalId,
    HealthcareProviderProfileUpdate update,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.medicalProfessionalProfile(professionalId),
      body: update.toJson(),
    );

    return HealthcareProviderProfile.fromJson(ApiJson.map(response.body));
  }

  Future<HealthcareProviderCredentialUploadIntent> createCredentialUploadIntent(
    HealthcareProviderCredentialUploadIntentRequest request,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.verificationCredentialUploadIntents,
      body: request.toJson(),
    );

    return HealthcareProviderCredentialUploadIntent.fromJson(
      ApiJson.map(response.body),
    );
  }

  Future<StorageUploadResult> uploadCredentialDocument({
    required String ownerId,
    required String subjectId,
    required String credentialType,
    required StorageUploadFile file,
    String subjectType = 'professional',
    Map<String, Object?> metadata = const <String, Object?>{},
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) {
    return _storageRepositoryOrDefault.uploadFile(
      assetType: LifeNestStorageAssetType.credentialDocument,
      ownerId: ownerId,
      file: file,
      visibility: LifeNestStorageVisibility.private,
      metadata: {
        'surface': 'doctor_credentials',
        'subjectId': subjectId,
        'subjectType': subjectType,
        'credentialType': credentialType,
        ...metadata,
      },
      cancelToken: cancelToken,
      onProgress: onProgress,
      requestDownloadUrl: true,
    );
  }

  Future<List<HealthcareProviderAvailabilityWindow>> fetchAvailability(
    String professionalId,
  ) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.medicalProfessionalAvailability(professionalId),
    );

    return ApiJson.mapList(response.body)
        .map(HealthcareProviderAvailabilityWindow.fromJson)
        .toList(growable: false);
  }

  Future<List<HealthcareProviderAvailabilitySlot>> fetchAvailabilitySlots(
    String professionalId,
    HealthcareProviderAvailabilitySlotQuery query,
  ) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.medicalProfessionalAvailabilitySlots(professionalId),
      queryParameters: query.toApiQueryParameters(),
    );

    final body = ApiJson.map(response.body);
    final slotsJson = body.containsKey('slots') ? body['slots'] : response.body;
    return ApiJson.mapList(
      slotsJson,
    ).map(HealthcareProviderAvailabilitySlot.fromJson).toList(growable: false);
  }

  Future<HealthcareProviderSlotHoldReadiness> checkSlotHoldReadiness(
    HealthcareProviderSlotHoldReadinessRequest request,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.consultationAvailabilityCheck,
      body: request.toJson(),
    );

    return HealthcareProviderSlotHoldReadiness.fromJson(
      ApiJson.map(response.body),
    );
  }

  Future<HealthcareProviderSlotHold> createSlotHold(
    HealthcareProviderSlotHoldRequest request,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.consultationHolds,
      body: request.toJson(),
    );

    return HealthcareProviderSlotHold.fromJson(ApiJson.map(response.body));
  }

  Future<HealthcareProviderSlotHold> releaseSlotHold(
    String holdId, {
    String? reason,
  }) async {
    final reservedHoldId = holdId.trim();
    final note = reason?.trim() ?? '';
    final response = await _apiClient.post(
      LifeNestApiEndpoints.consultationHoldRelease(reservedHoldId),
      body: {
        if (note.isNotEmpty) 'reason': note,
      },
    );

    return HealthcareProviderSlotHold.fromJson(ApiJson.map(response.body));
  }
}

class HealthcareProviderMarketplaceSnapshot {
  const HealthcareProviderMarketplaceSnapshot({
    required this.taxonomy,
    required this.profile,
    required this.availabilityWindows,
    required this.availabilitySlots,
  });

  final HealthcareProviderTaxonomy taxonomy;
  final HealthcareProviderProfile profile;
  final List<HealthcareProviderAvailabilityWindow> availabilityWindows;
  final List<HealthcareProviderAvailabilitySlot> availabilitySlots;

  static HealthcareProviderMarketplaceSnapshot fallback() {
    return HealthcareProviderMarketplaceSnapshot(
      taxonomy: HealthcareProviderTaxonomy.fallback(),
      profile: HealthcareProviderProfile.fallback(),
      availabilityWindows: const [
        HealthcareProviderAvailabilityWindow(
          id: 'fallback-monday',
          dayOfWeek: 1,
          startsAt: '09:00',
          endsAt: '17:00',
          slotMinutes: 30,
          timezone: 'Africa/Lagos',
          modes: ['video'],
          deliveryTypes: ['remote', 'home_visit'],
          urgencyTypes: ['routine', 'same_day'],
          sameDay: true,
          emergency: false,
          homeVisit: true,
          remoteConsultation: true,
        ),
        HealthcareProviderAvailabilityWindow(
          id: 'fallback-wednesday',
          dayOfWeek: 3,
          startsAt: '09:00',
          endsAt: '17:00',
          slotMinutes: 30,
          timezone: 'Africa/Lagos',
          modes: ['video'],
          deliveryTypes: ['remote', 'home_visit'],
          urgencyTypes: ['routine', 'same_day'],
          sameDay: true,
          emergency: false,
          homeVisit: true,
          remoteConsultation: true,
        ),
      ],
      availabilitySlots: const [
        HealthcareProviderAvailabilitySlot(
          professionalId: 'professional:fallback',
          startsAt: '2026-06-01T09:00:00.000Z',
          endsAt: '2026-06-01T09:30:00.000Z',
          mode: 'video',
          deliveryTypes: ['remote'],
          urgencyTypes: ['same_day'],
          sameDay: true,
          emergency: false,
          homeVisit: false,
          remoteConsultation: true,
          timezone: 'Africa/Lagos',
          windowId: 'fallback-monday',
        ),
      ],
    );
  }
}

class HealthcareProviderTaxonomy {
  const HealthcareProviderTaxonomy({
    required this.providerCategories,
    required this.patientGroups,
    required this.toolsAndEquipment,
    required this.equipmentFamiliarityLevels,
    required this.workPreferences,
    required this.shiftPreferences,
    required this.deliveryTypes,
    required this.urgencyTypes,
    required this.pricingUnits,
    required this.credentialTypes,
    required this.verificationStates,
    required this.trustBadgeTypes,
  });

  final List<String> providerCategories;
  final List<String> patientGroups;
  final List<String> toolsAndEquipment;
  final List<String> equipmentFamiliarityLevels;
  final List<String> workPreferences;
  final List<String> shiftPreferences;
  final List<String> deliveryTypes;
  final List<String> urgencyTypes;
  final List<String> pricingUnits;
  final List<String> credentialTypes;
  final List<String> verificationStates;
  final List<String> trustBadgeTypes;

  factory HealthcareProviderTaxonomy.fromJson(Map<String, Object?> json) {
    return HealthcareProviderTaxonomy(
      providerCategories: _trimmedStringList(json['providerCategories']),
      patientGroups: _trimmedStringList(json['patientGroups']),
      toolsAndEquipment: _trimmedStringList(json['toolsAndEquipment']),
      equipmentFamiliarityLevels: _trimmedStringList(
        json['equipmentFamiliarityLevels'],
      ),
      workPreferences: _trimmedStringList(json['workPreferences']),
      shiftPreferences: _trimmedStringList(json['shiftPreferences']),
      deliveryTypes: _trimmedStringList(json['deliveryTypes']),
      urgencyTypes: _trimmedStringList(json['urgencyTypes']),
      pricingUnits: _trimmedStringList(json['pricingUnits']),
      credentialTypes: _trimmedStringList(json['credentialTypes']),
      verificationStates: _trimmedStringList(json['verificationStates']),
      trustBadgeTypes: _trimmedStringList(json['trustBadgeTypes']),
    );
  }

  static HealthcareProviderTaxonomy fallback() {
    return const HealthcareProviderTaxonomy(
      providerCategories: ['visiting_nurse', 'elderly_caregiver'],
      patientGroups: ['elderly_care', 'dementia_support'],
      toolsAndEquipment: ['wheelchairs'],
      equipmentFamiliarityLevels: ['certified'],
      workPreferences: ['part_time', 'emergency_callouts'],
      shiftPreferences: ['day_shift'],
      deliveryTypes: ['remote', 'home_visit'],
      urgencyTypes: ['routine', 'same_day', 'emergency'],
      pricingUnits: ['hourly', 'emergency'],
      credentialTypes: ['professional_license', 'care_training_certificate'],
      verificationStates: ['submitted', 'in_review', 'approved'],
      trustBadgeTypes: ['credential_verified'],
    );
  }
}

class HealthcareProviderProfile {
  const HealthcareProviderProfile({
    required this.id,
    required this.userId,
    required this.displayName,
    required this.role,
    required this.specialties,
    required this.languages,
    required this.verificationStatus,
    required this.marketplaceProfile,
    this.district,
    this.rating,
  });

  final String id;
  final String userId;
  final String displayName;
  final String role;
  final List<String> specialties;
  final List<String> languages;
  final String? district;
  final double? rating;
  final String verificationStatus;
  final HealthcareProviderMarketplaceProfile marketplaceProfile;

  bool get approvedForDiscovery {
    return verificationStatus == 'approved' &&
        marketplaceProfile.safetyReview.moderationSafe &&
        marketplaceProfile.trustBadges.isNotEmpty;
  }

  factory HealthcareProviderProfile.fromJson(Map<String, Object?> json) {
    final marketplaceProfile = HealthcareProviderMarketplaceProfile.fromJson(
      ApiJson.map(json['marketplaceProfile']),
    );

    return HealthcareProviderProfile(
      id: ApiJson.stringValue(json['id'], 'professional:unknown'),
      userId: ApiJson.stringValue(json['userId'], 'user:unknown'),
      displayName:
          _optionalTrimmed(json['displayName']) ?? 'Healthcare provider',
      role: ApiJson.stringValue(
        json['role'],
        marketplaceProfile.primaryCategory,
      ),
      specialties: _trimmedStringList(json['specialties']),
      languages: _trimmedStringList(json['languages']),
      district: _optionalTrimmed(json['district']),
      rating: ApiJson.optionalDouble(json['rating']),
      verificationStatus: ApiJson.stringValue(
        json['verificationStatus'],
        'submitted',
      ),
      marketplaceProfile: marketplaceProfile,
    );
  }

  static HealthcareProviderProfile fallback() {
    return HealthcareProviderProfile(
      id: 'professional:fallback',
      userId: 'user:fallback',
      displayName: 'Healthcare provider',
      role: 'visiting_nurse',
      specialties: const ['elderly_care', 'dementia_support'],
      languages: const ['en'],
      district: 'Lagos Mainland',
      verificationStatus: 'submitted',
      marketplaceProfile: HealthcareProviderMarketplaceProfile.fallback(),
    );
  }
}

class HealthcareProviderMarketplaceProfile {
  const HealthcareProviderMarketplaceProfile({
    required this.providerCategories,
    required this.primaryCategory,
    required this.dynamicCategoryLabels,
    required this.credentials,
    required this.certifications,
    required this.yearsOfExperience,
    required this.languages,
    required this.patientGroups,
    required this.equipment,
    required this.pricing,
    required this.workPreferences,
    required this.shiftPreferences,
    required this.homeVisits,
    required this.remoteConsultations,
    required this.soloTeamPreference,
    required this.emergencyAvailability,
    required this.trustBadges,
    required this.escrowPreference,
    required this.allowUnscheduledBookings,
    required this.serviceOfferings,
    required this.safetyReview,
    this.carePhilosophy,
    this.serviceRadiusKm,
  });

  final List<String> providerCategories;
  final String primaryCategory;
  final List<String> dynamicCategoryLabels;
  final List<HealthcareProviderCredentialSummary> credentials;
  final List<HealthcareProviderCredentialSummary> certifications;
  final int yearsOfExperience;
  final List<String> languages;
  final List<String> patientGroups;
  final List<HealthcareProviderEquipmentFamiliarity> equipment;
  final String? carePhilosophy;
  final List<HealthcareProviderPricingEntry> pricing;
  final List<String> workPreferences;
  final List<String> shiftPreferences;
  final double? serviceRadiusKm;
  final bool homeVisits;
  final bool remoteConsultations;
  final String soloTeamPreference;
  final bool emergencyAvailability;
  final List<HealthcareProviderTrustBadge> trustBadges;
  final String escrowPreference;
  final bool allowUnscheduledBookings;
  final List<HealthcareProviderServiceOffering> serviceOfferings;
  final HealthcareProviderSafetyReview safetyReview;

  List<HealthcareProviderCredentialSummary> get credentialSummaries {
    return List<HealthcareProviderCredentialSummary>.unmodifiable([
      ...credentials,
      ...certifications,
    ]);
  }

  factory HealthcareProviderMarketplaceProfile.fromJson(
    Map<String, Object?> json,
  ) {
    final providerCategories = _trimmedStringList(json['providerCategories']);

    return HealthcareProviderMarketplaceProfile(
      providerCategories: providerCategories,
      primaryCategory: ApiJson.stringValue(
        json['primaryCategory'],
        providerCategories.isEmpty ? 'provider' : providerCategories.first,
      ),
      dynamicCategoryLabels: _trimmedStringList(json['dynamicCategoryLabels']),
      credentials: ApiJson.mapList(json['credentials'])
          .map(HealthcareProviderCredentialSummary.fromJson)
          .toList(growable: false),
      certifications: ApiJson.mapList(json['certifications'])
          .map(HealthcareProviderCredentialSummary.fromJson)
          .toList(growable: false),
      yearsOfExperience: ApiJson.intValue(json['yearsOfExperience']),
      languages: _trimmedStringList(json['languages']),
      patientGroups: _trimmedStringList(json['patientGroups']),
      equipment: ApiJson.mapList(json['equipment'])
          .map(HealthcareProviderEquipmentFamiliarity.fromJson)
          .toList(growable: false),
      carePhilosophy: _optionalTrimmed(json['carePhilosophy']),
      pricing: ApiJson.mapList(
        json['pricing'],
      ).map(HealthcareProviderPricingEntry.fromJson).toList(growable: false),
      workPreferences: _trimmedStringList(json['workPreferences']),
      shiftPreferences: _trimmedStringList(json['shiftPreferences']),
      serviceRadiusKm: ApiJson.optionalDouble(json['serviceRadiusKm']),
      homeVisits: ApiJson.boolValue(json['homeVisits']),
      remoteConsultations: ApiJson.boolValue(json['remoteConsultations'], true),
      soloTeamPreference: ApiJson.stringValue(
        json['soloTeamPreference'],
        'either',
      ),
      emergencyAvailability: ApiJson.boolValue(json['emergencyAvailability']),
      trustBadges: ApiJson.mapList(json['trustBadges'])
          .map(HealthcareProviderTrustBadge.fromJson)
          .where((badge) => badge.status == 'approved')
          .toList(growable: false),
      escrowPreference: ApiJson.stringValue(
        json['escrowPreference'],
        'not_configured',
      ),
      allowUnscheduledBookings: ApiJson.boolValue(
        json['allowUnscheduledBookings'],
      ),
      serviceOfferings: ApiJson.mapList(
        json['serviceOfferings'],
      ).map(HealthcareProviderServiceOffering.fromJson).toList(growable: false),
      safetyReview: HealthcareProviderSafetyReview.fromJson(
        ApiJson.map(json['safetyReview']),
      ),
    );
  }

  static HealthcareProviderMarketplaceProfile fallback() {
    return const HealthcareProviderMarketplaceProfile(
      providerCategories: ['visiting_nurse'],
      primaryCategory: 'visiting_nurse',
      dynamicCategoryLabels: [],
      credentials: [
        HealthcareProviderCredentialSummary(
          id: 'credential:fallback-license',
          credentialType: 'professional_license',
          title: 'Professional license',
          verificationStatus: 'in_review',
        ),
      ],
      certifications: [
        HealthcareProviderCredentialSummary(
          id: 'credential:fallback-training',
          credentialType: 'care_training_certificate',
          title: 'Care training certificate',
          verificationStatus: 'approved',
        ),
      ],
      yearsOfExperience: 8,
      languages: ['en'],
      patientGroups: ['elderly_care', 'dementia_support'],
      equipment: [
        HealthcareProviderEquipmentFamiliarity(
          tool: 'wheelchairs',
          familiarity: 'certified',
        ),
      ],
      carePhilosophy:
          'Calm, consent-led care with family updates and clear boundaries.',
      pricing: [
        HealthcareProviderPricingEntry(
          unit: 'hourly',
          amount: 12000,
          currency: 'NGN',
        ),
      ],
      workPreferences: ['part_time'],
      shiftPreferences: ['day_shift'],
      serviceRadiusKm: 12,
      homeVisits: true,
      remoteConsultations: true,
      soloTeamPreference: 'either',
      emergencyAvailability: true,
      trustBadges: [
        HealthcareProviderTrustBadge(
          type: 'credential_verified',
          label: 'Approved badge',
          status: 'approved',
          sourceCredentialIds: ['credential:fallback-training'],
        ),
      ],
      escrowPreference: 'not_configured',
      allowUnscheduledBookings: false,
      serviceOfferings: [],
      safetyReview: HealthcareProviderSafetyReview(
        moderationSafe: true,
        reviewRequired: false,
        reviewGate: 'none',
        signalCodes: [],
        publicGuidance: 'Profile copy is moderation-safe.',
      ),
    );
  }
}

class HealthcareProviderProfileUpdate {
  const HealthcareProviderProfileUpdate({
    this.displayName,
    this.providerCategories,
    this.dynamicCategoryLabels,
    this.yearsOfExperience,
    this.patientGroups,
    this.equipment,
    this.carePhilosophy,
    this.pricing,
    this.workPreferences,
    this.shiftPreferences,
    this.serviceRadiusKm,
    this.homeVisits,
    this.remoteConsultations,
    this.soloTeamPreference,
    this.emergencyAvailability,
    this.languages,
    this.allowUnscheduledBookings,
    this.serviceOfferings,
  });

  final String? displayName;
  final List<String>? providerCategories;
  final List<String>? dynamicCategoryLabels;
  final int? yearsOfExperience;
  final List<String>? patientGroups;
  final List<HealthcareProviderEquipmentFamiliarity>? equipment;
  final String? carePhilosophy;
  final List<HealthcareProviderPricingEntry>? pricing;
  final List<String>? workPreferences;
  final List<String>? shiftPreferences;
  final double? serviceRadiusKm;
  final bool? homeVisits;
  final bool? remoteConsultations;
  final String? soloTeamPreference;
  final bool? emergencyAvailability;
  final List<String>? languages;
  final bool? allowUnscheduledBookings;
  final List<HealthcareProviderServiceOffering>? serviceOfferings;

  Map<String, Object?> toJson() {
    return {
      if (_optionalTrimmed(displayName) != null)
        'displayName': _optionalTrimmed(displayName),
      if (providerCategories != null)
        'providerCategories': _trimmedListForBody(providerCategories!),
      if (dynamicCategoryLabels != null)
        'dynamicCategoryLabels': _trimmedListForBody(dynamicCategoryLabels!),
      if (yearsOfExperience != null) 'yearsOfExperience': yearsOfExperience,
      if (patientGroups != null)
        'patientGroups': _trimmedListForBody(patientGroups!),
      if (equipment != null)
        'equipment': equipment!.map((item) => item.toJson()).toList(),
      if (_optionalTrimmed(carePhilosophy) != null)
        'carePhilosophy': _optionalTrimmed(carePhilosophy),
      if (pricing != null)
        'pricing': pricing!.map((item) => item.toJson()).toList(),
      if (workPreferences != null)
        'workPreferences': _trimmedListForBody(workPreferences!),
      if (shiftPreferences != null)
        'shiftPreferences': _trimmedListForBody(shiftPreferences!),
      if (serviceRadiusKm != null) 'serviceRadiusKm': serviceRadiusKm,
      if (homeVisits != null) 'homeVisits': homeVisits,
      if (remoteConsultations != null)
        'remoteConsultations': remoteConsultations,
      if (_optionalTrimmed(soloTeamPreference) != null)
        'soloTeamPreference': _optionalTrimmed(soloTeamPreference),
      if (emergencyAvailability != null)
        'emergencyAvailability': emergencyAvailability,
      if (languages != null) 'languages': _trimmedListForBody(languages!),
      if (allowUnscheduledBookings != null)
        'allowUnscheduledBookings': allowUnscheduledBookings,
      if (serviceOfferings != null)
        'serviceOfferings': serviceOfferings!
            .map((item) => item.toJson())
            .toList(growable: false),
    };
  }
}

class HealthcareProviderCredentialSummary {
  const HealthcareProviderCredentialSummary({
    required this.id,
    required this.credentialType,
    required this.title,
    required this.verificationStatus,
    this.issuingBody,
    this.jurisdiction,
    this.licenseNumberLast4,
    this.issuedAt,
    this.expiresAt,
  });

  final String id;
  final String credentialType;
  final String title;
  final String? issuingBody;
  final String? jurisdiction;
  final String? licenseNumberLast4;
  final String? issuedAt;
  final String? expiresAt;
  final String verificationStatus;

  factory HealthcareProviderCredentialSummary.fromJson(
    Map<String, Object?> json,
  ) {
    return HealthcareProviderCredentialSummary(
      id: ApiJson.stringValue(json['id']),
      credentialType: ApiJson.stringValue(json['credentialType']),
      title: ApiJson.stringValue(json['title'], 'Credential'),
      issuingBody: _optionalTrimmed(json['issuingBody']),
      jurisdiction: _optionalTrimmed(json['jurisdiction']),
      licenseNumberLast4: _optionalTrimmed(json['licenseNumberLast4']),
      issuedAt: _optionalTrimmed(json['issuedAt']),
      expiresAt: _optionalTrimmed(json['expiresAt']),
      verificationStatus: ApiJson.stringValue(
        json['verificationStatus'],
        'pending',
      ),
    );
  }
}

class HealthcareProviderCredentialUploadIntentRequest {
  const HealthcareProviderCredentialUploadIntentRequest({
    required this.subjectId,
    required this.credentialType,
    required this.sha256,
    required this.mimeType,
    this.ownerId,
    this.subjectType = 'professional',
    this.sizeBytes,
    this.filename,
  });

  final String? ownerId;
  final String subjectId;
  final String subjectType;
  final String credentialType;
  final String sha256;
  final String mimeType;
  final int? sizeBytes;
  final String? filename;

  Map<String, Object?> toJson() {
    return {
      if (_optionalTrimmed(ownerId) != null)
        'ownerId': _optionalTrimmed(ownerId),
      'subjectId': subjectId.trim(),
      'subjectType': subjectType.trim(),
      'credentialType': credentialType.trim(),
      'sha256': sha256.trim(),
      'mimeType': mimeType.trim(),
      if (sizeBytes != null) 'sizeBytes': sizeBytes,
      if (_optionalTrimmed(filename) != null)
        'filename': _optionalTrimmed(filename),
    };
  }
}

class HealthcareProviderCredentialUploadIntent {
  const HealthcareProviderCredentialUploadIntent({
    required this.document,
    required this.upload,
    required this.policy,
  });

  final HealthcareProviderCredentialDocument document;
  final HealthcareProviderUploadTarget upload;
  final HealthcareProviderSignedUrlPolicy policy;

  factory HealthcareProviderCredentialUploadIntent.fromJson(
    Map<String, Object?> json,
  ) {
    return HealthcareProviderCredentialUploadIntent(
      document: HealthcareProviderCredentialDocument.fromJson(
        ApiJson.map(json['document']),
      ),
      upload: HealthcareProviderUploadTarget.fromJson(
        ApiJson.map(json['upload']),
      ),
      policy: HealthcareProviderSignedUrlPolicy.fromJson(
        ApiJson.map(json['policy']),
      ),
    );
  }
}

class HealthcareProviderCredentialDocument {
  const HealthcareProviderCredentialDocument({
    required this.id,
    required this.ownerId,
    required this.credentialType,
    required this.objectKey,
    required this.sha256,
    required this.mimeType,
    required this.scanStatus,
    required this.moderationStatus,
    required this.isPrivate,
    required this.createdAt,
    this.subjectId,
    this.subjectType,
    this.sizeBytes,
    this.filename,
  });

  final String id;
  final String ownerId;
  final String? subjectId;
  final String? subjectType;
  final String credentialType;
  final String objectKey;
  final String sha256;
  final String mimeType;
  final int? sizeBytes;
  final String? filename;
  final String scanStatus;
  final String moderationStatus;
  final bool isPrivate;
  final String createdAt;

  factory HealthcareProviderCredentialDocument.fromJson(
    Map<String, Object?> json,
  ) {
    return HealthcareProviderCredentialDocument(
      id: ApiJson.stringValue(json['id']),
      ownerId: ApiJson.stringValue(json['ownerId']),
      subjectId: _optionalTrimmed(json['subjectId']),
      subjectType: _optionalTrimmed(json['subjectType']),
      credentialType: ApiJson.stringValue(json['credentialType']),
      objectKey: ApiJson.stringValue(json['objectKey']),
      sha256: ApiJson.stringValue(json['sha256']),
      mimeType: ApiJson.stringValue(json['mimeType']),
      sizeBytes: json['sizeBytes'] == null
          ? null
          : ApiJson.intValue(json['sizeBytes']),
      filename: _optionalTrimmed(json['filename']),
      scanStatus: ApiJson.stringValue(json['scanStatus'], 'pending'),
      moderationStatus: ApiJson.stringValue(
        json['moderationStatus'],
        'pending',
      ),
      isPrivate: ApiJson.boolValue(json['private']),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }
}

class HealthcareProviderUploadTarget {
  const HealthcareProviderUploadTarget({
    required this.provider,
    required this.bucket,
    required this.objectKey,
    required this.sha256,
    required this.mimeType,
    required this.allowed,
    required this.signedUrlTtlSeconds,
    required this.signedUrl,
    required this.scanStatus,
    required this.moderationStatus,
  });

  final String provider;
  final String bucket;
  final String objectKey;
  final String sha256;
  final String mimeType;
  final bool allowed;
  final int signedUrlTtlSeconds;
  final Map<String, Object?> signedUrl;
  final String scanStatus;
  final String moderationStatus;

  factory HealthcareProviderUploadTarget.fromJson(Map<String, Object?> json) {
    return HealthcareProviderUploadTarget(
      provider: ApiJson.stringValue(json['provider']),
      bucket: ApiJson.stringValue(json['bucket']),
      objectKey: ApiJson.stringValue(json['objectKey']),
      sha256: ApiJson.stringValue(json['sha256']),
      mimeType: ApiJson.stringValue(json['mimeType']),
      allowed: ApiJson.boolValue(json['allowed']),
      signedUrlTtlSeconds: ApiJson.intValue(json['signedUrlTtlSeconds']),
      signedUrl: ApiJson.map(json['signedUrl']),
      scanStatus: ApiJson.stringValue(json['scanStatus'], 'pending'),
      moderationStatus: ApiJson.stringValue(
        json['moderationStatus'],
        'pending',
      ),
    );
  }
}

class HealthcareProviderSignedUrlPolicy {
  const HealthcareProviderSignedUrlPolicy({
    required this.provider,
    required this.privateBucket,
    required this.defaultTtlSeconds,
    required this.maxTtlSeconds,
    required this.upload,
    required this.download,
    required this.signing,
  });

  final String provider;
  final String privateBucket;
  final int defaultTtlSeconds;
  final int maxTtlSeconds;
  final Map<String, Object?> upload;
  final Map<String, Object?> download;
  final Map<String, Object?> signing;

  factory HealthcareProviderSignedUrlPolicy.fromJson(
    Map<String, Object?> json,
  ) {
    return HealthcareProviderSignedUrlPolicy(
      provider: ApiJson.stringValue(json['provider']),
      privateBucket: ApiJson.stringValue(json['privateBucket']),
      defaultTtlSeconds: ApiJson.intValue(json['defaultTtlSeconds']),
      maxTtlSeconds: ApiJson.intValue(json['maxTtlSeconds']),
      upload: ApiJson.map(json['upload']),
      download: ApiJson.map(json['download']),
      signing: ApiJson.map(json['signing']),
    );
  }
}

class HealthcareProviderEquipmentFamiliarity {
  const HealthcareProviderEquipmentFamiliarity({
    required this.tool,
    required this.familiarity,
  });

  final String tool;
  final String familiarity;

  factory HealthcareProviderEquipmentFamiliarity.fromJson(
    Map<String, Object?> json,
  ) {
    return HealthcareProviderEquipmentFamiliarity(
      tool: ApiJson.stringValue(json['tool']),
      familiarity: ApiJson.stringValue(json['familiarity'], 'experienced'),
    );
  }

  Map<String, Object?> toJson() {
    return {'tool': tool.trim(), 'familiarity': familiarity.trim()};
  }
}

class HealthcareProviderPricingEntry {
  const HealthcareProviderPricingEntry({
    required this.unit,
    required this.amount,
    required this.currency,
    this.label,
  });

  final String unit;
  final double amount;
  final String currency;
  final String? label;

  factory HealthcareProviderPricingEntry.fromJson(Map<String, Object?> json) {
    return HealthcareProviderPricingEntry(
      unit: ApiJson.stringValue(json['unit'], 'consultation'),
      amount: ApiJson.doubleValue(json['amount']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      label: _optionalTrimmed(json['label']),
    );
  }

  Map<String, Object?> toJson() {
    return {
      'unit': unit.trim(),
      'amount': amount,
      'currency': currency.trim(),
      if (_optionalTrimmed(label) != null) 'label': _optionalTrimmed(label),
    };
  }
}

class HealthcareProviderTrustBadge {
  const HealthcareProviderTrustBadge({
    required this.type,
    required this.label,
    required this.status,
    required this.sourceCredentialIds,
    this.issuedAt,
    this.expiresAt,
  });

  final String type;
  final String label;
  final String status;
  final List<String> sourceCredentialIds;
  final String? issuedAt;
  final String? expiresAt;

  factory HealthcareProviderTrustBadge.fromJson(Map<String, Object?> json) {
    return HealthcareProviderTrustBadge(
      type: ApiJson.stringValue(json['type']),
      label: ApiJson.stringValue(json['label'], 'Approved badge'),
      status: ApiJson.stringValue(json['status'], 'pending'),
      sourceCredentialIds: _trimmedStringList(json['sourceCredentialIds']),
      issuedAt: _optionalTrimmed(json['issuedAt']),
      expiresAt: _optionalTrimmed(json['expiresAt']),
    );
  }
}

class HealthcareProviderServiceOffering {
  const HealthcareProviderServiceOffering({
    required this.id,
    required this.name,
    required this.category,
    required this.patientGroups,
    required this.modes,
    required this.deliveryTypes,
    required this.urgencyTypes,
    required this.durationMinutes,
    required this.pricing,
    required this.active,
  });

  final String id;
  final String name;
  final String category;
  final List<String> patientGroups;
  final List<String> modes;
  final List<String> deliveryTypes;
  final List<String> urgencyTypes;
  final int durationMinutes;
  final List<HealthcareProviderPricingEntry> pricing;
  final bool active;

  factory HealthcareProviderServiceOffering.fromJson(
    Map<String, Object?> json,
  ) {
    return HealthcareProviderServiceOffering(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name'], 'Provider service'),
      category: ApiJson.stringValue(json['category'], 'provider'),
      patientGroups: _trimmedStringList(json['patientGroups']),
      modes: _trimmedStringList(json['modes']),
      deliveryTypes: _trimmedStringList(json['deliveryTypes']),
      urgencyTypes: _trimmedStringList(json['urgencyTypes']),
      durationMinutes: ApiJson.intValue(json['durationMinutes'], 30),
      pricing: ApiJson.mapList(
        json['pricing'],
      ).map(HealthcareProviderPricingEntry.fromJson).toList(growable: false),
      active: ApiJson.boolValue(json['active'], true),
    );
  }

  Map<String, Object?> toJson() {
    return {
      if (_optionalTrimmed(id) != null) 'id': _optionalTrimmed(id),
      'name': name.trim(),
      'category': category.trim(),
      'patientGroups': _trimmedListForBody(patientGroups),
      'modes': _trimmedListForBody(modes),
      'deliveryTypes': _trimmedListForBody(deliveryTypes),
      'urgencyTypes': _trimmedListForBody(urgencyTypes),
      'durationMinutes': durationMinutes,
      'pricing': pricing.map((item) => item.toJson()).toList(growable: false),
      'active': active,
    };
  }
}

class HealthcareProviderSafetyReview {
  const HealthcareProviderSafetyReview({
    required this.moderationSafe,
    required this.reviewRequired,
    required this.reviewGate,
    required this.signalCodes,
    required this.publicGuidance,
  });

  final bool moderationSafe;
  final bool reviewRequired;
  final String reviewGate;
  final List<String> signalCodes;
  final String publicGuidance;

  factory HealthcareProviderSafetyReview.fromJson(Map<String, Object?> json) {
    return HealthcareProviderSafetyReview(
      moderationSafe: ApiJson.boolValue(json['moderationSafe'], true),
      reviewRequired: ApiJson.boolValue(json['reviewRequired']),
      reviewGate: ApiJson.stringValue(json['reviewGate'], 'none'),
      signalCodes: _trimmedStringList(json['signalCodes']),
      publicGuidance: ApiJson.stringValue(
        json['publicGuidance'],
        'Profile copy is moderation-safe.',
      ),
    );
  }
}

class HealthcareProviderAvailabilityWindow {
  const HealthcareProviderAvailabilityWindow({
    required this.id,
    required this.dayOfWeek,
    required this.startsAt,
    required this.endsAt,
    required this.slotMinutes,
    required this.timezone,
    required this.modes,
    required this.deliveryTypes,
    required this.urgencyTypes,
    required this.sameDay,
    required this.emergency,
    required this.homeVisit,
    required this.remoteConsultation,
    this.location,
    this.notes,
    this.effectiveFrom,
    this.effectiveUntil,
  });

  final String id;
  final int dayOfWeek;
  final String startsAt;
  final String endsAt;
  final int slotMinutes;
  final String timezone;
  final List<String> modes;
  final List<String> deliveryTypes;
  final List<String> urgencyTypes;
  final bool sameDay;
  final bool emergency;
  final bool homeVisit;
  final bool remoteConsultation;
  final String? location;
  final String? notes;
  final String? effectiveFrom;
  final String? effectiveUntil;

  factory HealthcareProviderAvailabilityWindow.fromJson(
    Map<String, Object?> json,
  ) {
    return HealthcareProviderAvailabilityWindow(
      id: ApiJson.stringValue(json['id']),
      dayOfWeek: ApiJson.intValue(json['dayOfWeek']),
      startsAt: ApiJson.stringValue(json['startsAt']),
      endsAt: ApiJson.stringValue(json['endsAt']),
      slotMinutes: ApiJson.intValue(json['slotMinutes'], 30),
      timezone: ApiJson.stringValue(json['timezone'], 'Africa/Lagos'),
      modes: _trimmedStringList(json['modes']),
      deliveryTypes: _trimmedStringList(json['deliveryTypes']),
      urgencyTypes: _trimmedStringList(json['urgencyTypes']),
      sameDay: ApiJson.boolValue(json['sameDay']),
      emergency: ApiJson.boolValue(json['emergency']),
      homeVisit: ApiJson.boolValue(json['homeVisit']),
      remoteConsultation: ApiJson.boolValue(json['remoteConsultation']),
      location: _optionalTrimmed(json['location']),
      notes: _optionalTrimmed(json['notes']),
      effectiveFrom: _optionalTrimmed(json['effectiveFrom']),
      effectiveUntil: _optionalTrimmed(json['effectiveUntil']),
    );
  }
}

class HealthcareProviderAvailabilitySlotQuery {
  const HealthcareProviderAvailabilitySlotQuery({
    this.from,
    this.to,
    this.durationMinutes,
    this.mode,
    this.deliveryType,
    this.urgency,
    this.sameDay,
    this.emergency,
    this.homeVisit,
    this.remoteConsultation,
  });

  final String? from;
  final String? to;
  final int? durationMinutes;
  final String? mode;
  final String? deliveryType;
  final String? urgency;
  final bool? sameDay;
  final bool? emergency;
  final bool? homeVisit;
  final bool? remoteConsultation;

  Map<String, Object?> toApiQueryParameters() {
    return {
      if (_optionalTrimmed(from) != null) 'from': _optionalTrimmed(from),
      if (_optionalTrimmed(to) != null) 'to': _optionalTrimmed(to),
      if (durationMinutes != null) 'durationMinutes': durationMinutes,
      if (_optionalTrimmed(mode) != null) 'mode': _optionalTrimmed(mode),
      if (_optionalTrimmed(deliveryType) != null)
        'deliveryType': _optionalTrimmed(deliveryType),
      if (_optionalTrimmed(urgency) != null)
        'urgency': _optionalTrimmed(urgency),
      if (sameDay != null) 'sameDay': sameDay,
      if (emergency != null) 'emergency': emergency,
      if (homeVisit != null) 'homeVisit': homeVisit,
      if (remoteConsultation != null) 'remoteConsultation': remoteConsultation,
    };
  }
}

class HealthcareProviderAvailabilitySlot {
  const HealthcareProviderAvailabilitySlot({
    required this.professionalId,
    required this.startsAt,
    required this.endsAt,
    required this.mode,
    required this.deliveryTypes,
    required this.urgencyTypes,
    required this.sameDay,
    required this.emergency,
    required this.homeVisit,
    required this.remoteConsultation,
    required this.timezone,
    required this.windowId,
  });

  final String professionalId;
  final String startsAt;
  final String endsAt;
  final String mode;
  final List<String> deliveryTypes;
  final List<String> urgencyTypes;
  final bool sameDay;
  final bool emergency;
  final bool homeVisit;
  final bool remoteConsultation;
  final String timezone;
  final String windowId;

  factory HealthcareProviderAvailabilitySlot.fromJson(
    Map<String, Object?> json,
  ) {
    return HealthcareProviderAvailabilitySlot(
      professionalId: ApiJson.stringValue(json['professionalId']),
      startsAt: ApiJson.stringValue(json['startsAt']),
      endsAt: ApiJson.stringValue(json['endsAt']),
      mode: ApiJson.stringValue(json['mode'], 'video'),
      deliveryTypes: _trimmedStringList(json['deliveryTypes']),
      urgencyTypes: _trimmedStringList(json['urgencyTypes']),
      sameDay: ApiJson.boolValue(json['sameDay']),
      emergency: ApiJson.boolValue(json['emergency']),
      homeVisit: ApiJson.boolValue(json['homeVisit']),
      remoteConsultation: ApiJson.boolValue(json['remoteConsultation']),
      timezone: ApiJson.stringValue(json['timezone'], 'Africa/Lagos'),
      windowId: ApiJson.stringValue(json['windowId']),
    );
  }
}

class HealthcareProviderSlotHoldReadinessRequest {
  const HealthcareProviderSlotHoldReadinessRequest({
    required this.professionalId,
    required this.scheduledFor,
    this.durationMinutes,
    this.mode,
    this.deliveryType,
    this.urgency,
    this.excludeConsultationId,
    this.excludeHoldId,
  });

  final String professionalId;
  final String scheduledFor;
  final int? durationMinutes;
  final String? mode;
  final String? deliveryType;
  final String? urgency;
  final String? excludeConsultationId;
  final String? excludeHoldId;

  Map<String, Object?> toJson() {
    return {
      'professionalId': professionalId.trim(),
      'scheduledFor': scheduledFor.trim(),
      if (durationMinutes != null) 'durationMinutes': durationMinutes,
      if (_optionalTrimmed(mode) != null) 'mode': _optionalTrimmed(mode),
      if (_optionalTrimmed(deliveryType) != null)
        'deliveryType': _optionalTrimmed(deliveryType),
      if (_optionalTrimmed(urgency) != null)
        'urgency': _optionalTrimmed(urgency),
      if (_optionalTrimmed(excludeConsultationId) != null)
        'excludeConsultationId': _optionalTrimmed(excludeConsultationId),
      if (_optionalTrimmed(excludeHoldId) != null)
        'excludeHoldId': _optionalTrimmed(excludeHoldId),
    };
  }
}

class HealthcareProviderSlotHoldRequest
    extends HealthcareProviderSlotHoldReadinessRequest {
  const HealthcareProviderSlotHoldRequest({
    required super.professionalId,
    required super.scheduledFor,
    this.patientId,
    this.serviceOfferingId,
    this.homeVisitAddress,
    this.idempotencyKey,
    this.expiresInMinutes,
    super.durationMinutes,
    super.mode,
    super.deliveryType,
    super.urgency,
  });

  final String? patientId;
  final String? serviceOfferingId;
  final Map<String, Object?>? homeVisitAddress;
  final String? idempotencyKey;
  final int? expiresInMinutes;

  @override
  Map<String, Object?> toJson() {
    return {
      ...super.toJson(),
      if (_optionalTrimmed(patientId) != null)
        'patientId': _optionalTrimmed(patientId),
      if (_optionalTrimmed(serviceOfferingId) != null)
        'serviceOfferingId': _optionalTrimmed(serviceOfferingId),
      if (homeVisitAddress != null) 'homeVisitAddress': homeVisitAddress,
      if (_optionalTrimmed(idempotencyKey) != null)
        'idempotencyKey': _optionalTrimmed(idempotencyKey),
      if (expiresInMinutes != null) 'expiresInMinutes': expiresInMinutes,
    };
  }
}

class HealthcareProviderSlotHoldReadiness {
  const HealthcareProviderSlotHoldReadiness({
    required this.professionalId,
    required this.available,
    required this.startsAt,
    required this.endsAt,
    this.reason,
    this.windowId,
  });

  final String professionalId;
  final bool available;
  final String startsAt;
  final String endsAt;
  final String? reason;
  final String? windowId;

  factory HealthcareProviderSlotHoldReadiness.fromJson(
    Map<String, Object?> json,
  ) {
    return HealthcareProviderSlotHoldReadiness(
      professionalId: ApiJson.stringValue(json['professionalId']),
      available: ApiJson.boolValue(json['available']),
      startsAt: ApiJson.stringValue(json['startsAt']),
      endsAt: ApiJson.stringValue(json['endsAt']),
      reason: _optionalTrimmed(json['reason']),
      windowId: _optionalTrimmed(json['windowId']),
    );
  }
}

class HealthcareProviderSlotHold {
  const HealthcareProviderSlotHold({
    required this.id,
    required this.patientId,
    required this.professionalId,
    required this.startsAt,
    required this.endsAt,
    required this.durationMinutes,
    required this.mode,
    required this.deliveryType,
    required this.urgency,
    required this.status,
    required this.expiresAt,
    required this.createdAt,
    required this.updatedAt,
    this.serviceOfferingId,
    this.idempotencyKey,
  });

  final String id;
  final String patientId;
  final String professionalId;
  final String? serviceOfferingId;
  final String startsAt;
  final String endsAt;
  final int durationMinutes;
  final String mode;
  final String deliveryType;
  final String urgency;
  final String status;
  final String? idempotencyKey;
  final String expiresAt;
  final String createdAt;
  final String updatedAt;

  factory HealthcareProviderSlotHold.fromJson(Map<String, Object?> json) {
    return HealthcareProviderSlotHold(
      id: ApiJson.stringValue(json['id']),
      patientId: ApiJson.stringValue(json['patientId']),
      professionalId: ApiJson.stringValue(json['professionalId']),
      serviceOfferingId: _optionalTrimmed(json['serviceOfferingId']),
      startsAt: ApiJson.stringValue(json['startsAt']),
      endsAt: ApiJson.stringValue(json['endsAt']),
      durationMinutes: ApiJson.intValue(json['durationMinutes'], 30),
      mode: ApiJson.stringValue(json['mode'], 'video'),
      deliveryType: ApiJson.stringValue(json['deliveryType'], 'remote'),
      urgency: ApiJson.stringValue(json['urgency'], 'routine'),
      status: ApiJson.stringValue(json['status'], 'held'),
      idempotencyKey: _optionalTrimmed(json['idempotencyKey']),
      expiresAt: ApiJson.stringValue(json['expiresAt']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
    );
  }
}

String? _optionalTrimmed(Object? value) {
  final text = ApiJson.optionalString(value)?.trim();
  return text == null || text.isEmpty ? null : text;
}

List<String> _trimmedStringList(Object? value) {
  return ApiJson.stringList(value)
      .map((item) => item.trim())
      .where((item) => item.isNotEmpty)
      .toList(growable: false);
}

List<String> _trimmedListForBody(List<String> values) {
  return values
      .map((item) => item.trim())
      .where((item) => item.isNotEmpty)
      .toList(growable: false);
}
