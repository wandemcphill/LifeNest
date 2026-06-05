import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class AwarenessRepository {
  final ApiClient _apiClient;

  const AwarenessRepository(this._apiClient);

  Future<AwarenessSnapshot> fetchSnapshot() async {
    final policy = await fetchPolicy();
    final campaigns = await fetchCampaigns();
    final impactSummary = await fetchImpactSummary();
    final bloodSummary = await fetchBloodSummary();
    final bloodRequests = await fetchBloodRequests();

    return AwarenessSnapshot(
      policy: policy,
      campaigns: campaigns,
      impactSummary: impactSummary,
      bloodSummary: bloodSummary,
      bloodRequests: bloodRequests,
    );
  }

  Future<AwarenessPolicy> fetchPolicy() async {
    final response = await _apiClient.get(LifeNestApiEndpoints.awarenessPolicy);
    return AwarenessPolicy.fromJson(ApiJson.map(response.body));
  }

  Future<List<AwarenessCampaign>> fetchCampaigns({String? status}) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.awarenessCampaigns,
      queryParameters: {if (status != null) 'status': status},
    );

    return ApiJson.mapList(
      response.body,
    ).map(AwarenessCampaign.fromJson).toList(growable: false);
  }

  Future<AwarenessImpactSummary> fetchImpactSummary() async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.awarenessImpactSummary,
    );
    return AwarenessImpactSummary.fromJson(ApiJson.map(response.body));
  }

  Future<AwarenessBloodSummary> fetchBloodSummary() async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.awarenessBloodSummary,
    );
    return AwarenessBloodSummary.fromJson(ApiJson.map(response.body));
  }

  Future<List<AwarenessBloodRequest>> fetchBloodRequests({
    String? urgency,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.awarenessBloodRequests,
      queryParameters: {if (urgency != null) 'urgency': urgency},
    );

    return ApiJson.mapList(
      response.body,
    ).map(AwarenessBloodRequest.fromJson).toList(growable: false);
  }

  Future<AwarenessDonorPledgeResult> createDonorPledge(
    CreateAwarenessDonorPledgeInput input,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.awarenessDonorPledges,
      body: input.toJson(),
    );
    return AwarenessDonorPledgeResult.fromJson(ApiJson.map(response.body));
  }
}

class AwarenessSnapshot {
  final AwarenessPolicy policy;
  final List<AwarenessCampaign> campaigns;
  final AwarenessImpactSummary impactSummary;
  final AwarenessBloodSummary bloodSummary;
  final List<AwarenessBloodRequest> bloodRequests;

  const AwarenessSnapshot({
    required this.policy,
    required this.campaigns,
    required this.impactSummary,
    required this.bloodSummary,
    required this.bloodRequests,
  });

  AwarenessCampaign get primaryCampaign {
    return campaigns.isEmpty ? AwarenessCampaign.demo() : campaigns.first;
  }

  AwarenessBloodRequest get primaryBloodRequest {
    return bloodRequests.isEmpty
        ? AwarenessBloodRequest.demo()
        : bloodRequests.first;
  }

  factory AwarenessSnapshot.demo() {
    final impact = AwarenessImpactCounts(
      screening: 847,
      donation: 312,
      appointment: 120,
      education: 94000,
      recovery: 203,
      awareness: 18400,
    );

    return AwarenessSnapshot(
      policy: AwarenessPolicy.demo(),
      campaigns: [AwarenessCampaign.demo(impact: impact)],
      impactSummary: AwarenessImpactSummary(
        generatedAt: '2026-05-27T00:00:00.000Z',
        totalLivesTouched: 1666,
        campaigns: 2,
        impact: impact,
      ),
      bloodSummary: AwarenessBloodSummary(
        activeRequests: 2,
        criticalRequests: 1,
        donorPledges: 0,
        neededUnitsByBloodType: const {'O+': 6, 'AB-': 2},
        safetyNote:
            'Blood donation matching is educational and coordination-only until a verified facility screens the donor.',
      ),
      bloodRequests: [AwarenessBloodRequest.demo()],
    );
  }
}

class AwarenessPolicy {
  final bool diagnosticLanguageAllowed;
  final String clinicalEligibilityDecision;
  final String amplificationCurrency;
  final String misinformationAmplification;
  final String donorPrivacy;
  final List<String> supportedImpactTypes;
  final List<String> bloodTypes;
  final bool lowBandwidthReady;

  const AwarenessPolicy({
    required this.diagnosticLanguageAllowed,
    required this.clinicalEligibilityDecision,
    required this.amplificationCurrency,
    required this.misinformationAmplification,
    required this.donorPrivacy,
    required this.supportedImpactTypes,
    required this.bloodTypes,
    required this.lowBandwidthReady,
  });

  factory AwarenessPolicy.fromJson(Map<String, Object?> json) {
    return AwarenessPolicy(
      diagnosticLanguageAllowed: ApiJson.boolValue(
        json['diagnosticLanguageAllowed'],
      ),
      clinicalEligibilityDecision: ApiJson.stringValue(
        json['clinicalEligibilityDecision'],
        'verified_facility_only',
      ),
      amplificationCurrency: ApiJson.stringValue(
        json['amplificationCurrency'],
        'nestpulse',
      ),
      misinformationAmplification: ApiJson.stringValue(
        json['misinformationAmplification'],
        'blocked',
      ),
      donorPrivacy: ApiJson.stringValue(
        json['donorPrivacy'],
        'contact_consent_required',
      ),
      supportedImpactTypes: ApiJson.stringList(json['supportedImpactTypes']),
      bloodTypes: ApiJson.stringList(json['bloodTypes']),
      lowBandwidthReady: ApiJson.boolValue(json['lowBandwidthReady'], true),
    );
  }

  factory AwarenessPolicy.demo() {
    return const AwarenessPolicy(
      diagnosticLanguageAllowed: false,
      clinicalEligibilityDecision: 'verified_facility_only',
      amplificationCurrency: 'nestpulse',
      misinformationAmplification: 'blocked',
      donorPrivacy: 'contact_consent_required',
      supportedImpactTypes: [
        'screening',
        'donation',
        'appointment',
        'education',
        'recovery',
        'awareness',
      ],
      bloodTypes: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'],
      lowBandwidthReady: true,
    );
  }
}

class AwarenessCampaign {
  final String id;
  final String title;
  final String topic;
  final String status;
  final String countryCode;
  final String region;
  final List<String> languageCodes;
  final String summary;
  final String safetyLabel;
  final int communityAmplifiers;
  final int nestPulseAmplification;
  final AwarenessImpactCounts impact;
  final String createdAt;
  final String? endsAt;

  const AwarenessCampaign({
    required this.id,
    required this.title,
    required this.topic,
    required this.status,
    required this.countryCode,
    required this.region,
    required this.languageCodes,
    required this.summary,
    required this.safetyLabel,
    required this.communityAmplifiers,
    required this.nestPulseAmplification,
    required this.impact,
    required this.createdAt,
    this.endsAt,
  });

  factory AwarenessCampaign.fromJson(Map<String, Object?> json) {
    return AwarenessCampaign(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title'], 'Community campaign'),
      topic: ApiJson.stringValue(json['topic'], 'Awareness'),
      status: ApiJson.stringValue(json['status'], 'active'),
      countryCode: ApiJson.stringValue(json['countryCode'], 'NG'),
      region: ApiJson.stringValue(json['region'], 'Nigeria'),
      languageCodes: ApiJson.stringList(json['languageCodes']),
      summary: ApiJson.stringValue(json['summary']),
      safetyLabel: ApiJson.stringValue(json['safetyLabel']),
      communityAmplifiers: ApiJson.intValue(json['communityAmplifiers']),
      nestPulseAmplification: ApiJson.intValue(json['nestPulseAmplification']),
      impact: AwarenessImpactCounts.fromJson(ApiJson.map(json['impact'])),
      createdAt: ApiJson.stringValue(json['createdAt']),
      endsAt: ApiJson.optionalString(json['endsAt']),
    );
  }

  factory AwarenessCampaign.demo({AwarenessImpactCounts? impact}) {
    return AwarenessCampaign(
      id: 'campaign-hiv-awareness-ng-2026',
      title: 'Know Your Status',
      topic: 'HIV awareness across Nigeria',
      status: 'active',
      countryCode: 'NG',
      region: 'Nigeria',
      languageCodes: const ['en', 'yo', 'ig', 'ha'],
      summary:
          'Community education for HIV testing, stigma reduction, PrEP awareness, and clinic escalation.',
      safetyLabel:
          'Educational campaign only; clinic testing and licensed care are encouraged.',
      communityAmplifiers: 18400,
      nestPulseAmplification: 820,
      impact:
          impact ??
          const AwarenessImpactCounts(
            screening: 847,
            donation: 0,
            appointment: 120,
            education: 94000,
            recovery: 203,
            awareness: 18400,
          ),
      createdAt: '2026-05-01T08:00:00.000Z',
      endsAt: '2026-06-30T23:59:59.000Z',
    );
  }
}

class AwarenessImpactSummary {
  final String generatedAt;
  final int totalLivesTouched;
  final int campaigns;
  final AwarenessImpactCounts impact;

  const AwarenessImpactSummary({
    required this.generatedAt,
    required this.totalLivesTouched,
    required this.campaigns,
    required this.impact,
  });

  factory AwarenessImpactSummary.fromJson(Map<String, Object?> json) {
    return AwarenessImpactSummary(
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      totalLivesTouched: ApiJson.intValue(json['totalLivesTouched']),
      campaigns: ApiJson.intValue(json['campaigns']),
      impact: AwarenessImpactCounts.fromJson(ApiJson.map(json['impact'])),
    );
  }
}

class AwarenessImpactCounts {
  final int screening;
  final int donation;
  final int appointment;
  final int education;
  final int recovery;
  final int awareness;

  const AwarenessImpactCounts({
    required this.screening,
    required this.donation,
    required this.appointment,
    required this.education,
    required this.recovery,
    required this.awareness,
  });

  factory AwarenessImpactCounts.fromJson(Map<String, Object?> json) {
    return AwarenessImpactCounts(
      screening: ApiJson.intValue(json['screening']),
      donation: ApiJson.intValue(json['donation']),
      appointment: ApiJson.intValue(json['appointment']),
      education: ApiJson.intValue(json['education']),
      recovery: ApiJson.intValue(json['recovery']),
      awareness: ApiJson.intValue(json['awareness']),
    );
  }
}

class AwarenessBloodSummary {
  final int activeRequests;
  final int criticalRequests;
  final int donorPledges;
  final Map<String, int> neededUnitsByBloodType;
  final String safetyNote;

  const AwarenessBloodSummary({
    required this.activeRequests,
    required this.criticalRequests,
    required this.donorPledges,
    required this.neededUnitsByBloodType,
    required this.safetyNote,
  });

  factory AwarenessBloodSummary.fromJson(Map<String, Object?> json) {
    final units = ApiJson.map(json['neededUnitsByBloodType']);

    return AwarenessBloodSummary(
      activeRequests: ApiJson.intValue(json['activeRequests']),
      criticalRequests: ApiJson.intValue(json['criticalRequests']),
      donorPledges: ApiJson.intValue(json['donorPledges']),
      neededUnitsByBloodType: Map<String, int>.unmodifiable(
        units.map((key, value) => MapEntry(key, ApiJson.intValue(value))),
      ),
      safetyNote: ApiJson.stringValue(json['safetyNote']),
    );
  }
}

class AwarenessBloodRequest {
  final String id;
  final List<String> bloodTypes;
  final String facilityName;
  final String city;
  final String urgency;
  final int unitsNeeded;
  final String contactWindow;
  final String safetyNote;
  final String createdAt;

  const AwarenessBloodRequest({
    required this.id,
    required this.bloodTypes,
    required this.facilityName,
    required this.city,
    required this.urgency,
    required this.unitsNeeded,
    required this.contactWindow,
    required this.safetyNote,
    required this.createdAt,
  });

  factory AwarenessBloodRequest.fromJson(Map<String, Object?> json) {
    return AwarenessBloodRequest(
      id: ApiJson.stringValue(json['id']),
      bloodTypes: ApiJson.stringList(json['bloodTypes']),
      facilityName: ApiJson.stringValue(json['facilityName']),
      city: ApiJson.stringValue(json['city']),
      urgency: ApiJson.stringValue(json['urgency'], 'routine'),
      unitsNeeded: ApiJson.intValue(json['unitsNeeded']),
      contactWindow: ApiJson.stringValue(json['contactWindow']),
      safetyNote: ApiJson.stringValue(json['safetyNote']),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }

  factory AwarenessBloodRequest.demo() {
    return const AwarenessBloodRequest(
      id: 'blood-request-luth-o-positive',
      bloodTypes: ['O+'],
      facilityName: 'Lagos University Teaching Hospital',
      city: 'Lagos',
      urgency: 'critical',
      unitsNeeded: 6,
      contactWindow: 'within 4 hours',
      safetyNote:
          'Emergency blood requests are routed to verified facilities; donors must pass clinical screening.',
      createdAt: '2026-05-27T16:45:00.000Z',
    );
  }
}

class AwarenessDonorPledgeResult {
  final bool accepted;
  final AwarenessDonorPledge pledge;

  const AwarenessDonorPledgeResult({
    required this.accepted,
    required this.pledge,
  });

  factory AwarenessDonorPledgeResult.fromJson(Map<String, Object?> json) {
    return AwarenessDonorPledgeResult(
      accepted: ApiJson.boolValue(json['accepted']),
      pledge: AwarenessDonorPledge.fromJson(ApiJson.map(json['pledge'])),
    );
  }
}

class AwarenessDonorPledge {
  final String id;
  final String userId;
  final String bloodType;
  final String city;
  final String? requestId;
  final bool contactConsent;
  final String status;
  final String safetyNote;
  final String createdAt;

  const AwarenessDonorPledge({
    required this.id,
    required this.userId,
    required this.bloodType,
    required this.city,
    required this.contactConsent,
    required this.status,
    required this.safetyNote,
    required this.createdAt,
    this.requestId,
  });

  factory AwarenessDonorPledge.fromJson(Map<String, Object?> json) {
    return AwarenessDonorPledge(
      id: ApiJson.stringValue(json['id']),
      userId: ApiJson.stringValue(json['userId'], 'anonymous'),
      bloodType: ApiJson.stringValue(json['bloodType']),
      city: ApiJson.stringValue(json['city']),
      requestId: ApiJson.optionalString(json['requestId']),
      contactConsent: ApiJson.boolValue(json['contactConsent']),
      status: ApiJson.stringValue(json['status'], 'received'),
      safetyNote: ApiJson.stringValue(json['safetyNote']),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }
}

class CreateAwarenessDonorPledgeInput {
  final String bloodType;
  final String city;
  final String? requestId;
  final String? userId;
  final bool contactConsent;

  const CreateAwarenessDonorPledgeInput({
    required this.bloodType,
    required this.city,
    this.requestId,
    this.userId,
    this.contactConsent = true,
  });

  Map<String, Object?> toJson() {
    return {
      if (userId != null) 'userId': userId,
      'bloodType': bloodType,
      'city': city,
      if (requestId != null) 'requestId': requestId,
      'contactConsent': contactConsent,
    };
  }
}
