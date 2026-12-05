import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

enum CrisisDestinationKind { dial, open }

class CrisisDestinationAction {
  const CrisisDestinationAction({
    required this.kind,
    required this.label,
    required this.target,
    required this.announcement,
  });

  final CrisisDestinationKind kind;
  final String label;
  final String target;
  final String announcement;
}

class CrisisDestination {
  const CrisisDestination({
    required this.id,
    required this.name,
    required this.detail,
    required this.actions,
  });

  final String id;
  final String name;
  final String detail;
  final List<CrisisDestinationAction> actions;
}

enum CrisisEscalationChannel { triage, moderation, local, rejected }

class CrisisLocalEscalation {
  const CrisisLocalEscalation({required this.at, required this.note});

  final DateTime at;
  final String note;
}

class CrisisEscalationResult {
  const CrisisEscalationResult({
    required this.channel,
    required this.summary,
    required this.escalationRequired,
    required this.emergencyDetected,
    this.recommendedAction,
    this.caseId,
  });

  final CrisisEscalationChannel channel;
  final String summary;
  final bool escalationRequired;
  final bool emergencyDetected;
  final String? recommendedAction;
  final String? caseId;

  factory CrisisEscalationResult.fromTriage(Map<String, Object?> json) {
    final emergency = ApiJson.boolValue(json['emergencyDetected']);
    final escalation =
        ApiJson.boolValue(json['escalationRequired']) || emergency;
    final action = ApiJson.optionalString(json['recommendedAction']);
    final summary = emergency
        ? 'This was flagged as urgent. Dial 112 or 199. LifeNest did not place a call.'
        : 'A review flag was sent. It does not replace a helpline.';
    return CrisisEscalationResult(
      channel: CrisisEscalationChannel.triage,
      summary: summary,
      escalationRequired: escalation,
      emergencyDetected: emergency,
      recommendedAction: action,
    );
  }

  factory CrisisEscalationResult.fromModeration(Map<String, Object?> json) {
    final caseRecord = ApiJson.optionalMap(json['case']);
    final caseId = caseRecord == null
        ? null
        : ApiJson.optionalString(caseRecord['id']);
    final created = ApiJson.boolValue(json['caseCreated']) && caseId != null;
    final summary = created
        ? 'A moderation case was opened: $caseId. It does not replace a helpline.'
        : 'The note was analyzed. No moderation case was opened.';
    return CrisisEscalationResult(
      channel: CrisisEscalationChannel.moderation,
      summary: summary,
      escalationRequired: ApiJson.boolValue(json['escalationRequired']),
      emergencyDetected: false,
      caseId: created ? caseId : null,
    );
  }
}

/// Public Nigeria crisis lines, plus a review flag.
///
/// Dial and open use the device telephone and browser. A Nest rejection is
/// not stored as a saved flag.
class CrisisSupportRepository {
  CrisisSupportRepository({
    ApiClient? client,
    List<CrisisLocalEscalation>? localLog,
  }) : _client = client,
       localLog = localLog ?? <CrisisLocalEscalation>[];

  final ApiClient? _client;

  /// Session-only record used when triage and moderation analyze both fail.
  final List<CrisisLocalEscalation> localLog;

  static const destinations = <CrisisDestination>[
    CrisisDestination(
      id: 'emergency-112',
      name: 'Emergency — 112',
      detail:
          'Nigeria emergency number for police, fire, and ambulance coordination.',
      actions: [
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 112',
          target: 'tel:112',
          announcement:
              'Dial 112 from your phone. LifeNest does not place the call.',
        ),
      ],
    ),
    CrisisDestination(
      id: 'police-199',
      name: 'Nigeria Police — 199',
      detail: 'Nigeria Police emergency short code.',
      actions: [
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 199',
          target: 'tel:199',
          announcement:
              'Dial 199 from your phone. LifeNest does not place the call.',
        ),
      ],
    ),
    CrisisDestination(
      id: 'surpin',
      name: 'SURPIN',
      detail:
          'Suicide Research and Prevention Initiative at Lagos University Teaching Hospital. 24-hour suicide prevention lines.',
      actions: [
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 0908 021 7554',
          target: 'tel:09080217554',
          announcement:
              'Dial 0908 021 7554 from your phone. LifeNest does not place the call.',
        ),
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 0903 440 0009',
          target: 'tel:09034400009',
          announcement:
              'Dial 0903 440 0009 from your phone. LifeNest does not place the call.',
        ),
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 0814 224 3107',
          target: 'tel:08142243107',
          announcement:
              'Dial 0814 224 3107 from your phone. LifeNest does not place the call.',
        ),
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 0701 386 3231',
          target: 'tel:07013863231',
          announcement:
              'Dial 0701 386 3231 from your phone. LifeNest does not place the call.',
        ),
      ],
    ),
    CrisisDestination(
      id: 'mani',
      name: 'MANI',
      detail:
          'Mentally Aware Nigeria Initiative. Open their site for the current mental health line. For an immediate suicide crisis, use SURPIN, 112, or 199.',
      actions: [
        CrisisDestinationAction(
          kind: CrisisDestinationKind.open,
          label: 'Open MANI',
          target: 'https://mentallyaware.org',
          announcement:
              'Open https://mentallyaware.org in your browser. LifeNest does not open it from here.',
        ),
      ],
    ),
    CrisisDestination(
      id: 'lagos-dsva',
      name: 'Lagos DSVA',
      detail:
          'Lagos State Domestic and Sexual Violence Agency. Toll-free line for domestic and sexual violence.',
      actions: [
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 08000 333 333',
          target: 'tel:08000333333',
          announcement:
              'Dial 08000 333 333 from your phone. LifeNest does not place the call.',
        ),
      ],
    ),
    CrisisDestination(
      id: 'warif',
      name: 'WARIF',
      detail:
          'Women at Risk International Foundation crisis centre. Support after sexual assault.',
      actions: [
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 0800 921 0009',
          target: 'tel:08009210009',
          announcement:
              'Dial 0800 921 0009 from your phone. LifeNest does not place the call.',
        ),
        CrisisDestinationAction(
          kind: CrisisDestinationKind.open,
          label: 'Open WARIF',
          target: 'https://warifng.org',
          announcement:
              'Open https://warifng.org in your browser. LifeNest does not open it from here.',
        ),
      ],
    ),
    CrisisDestination(
      id: 'cece-yara',
      name: 'Cece Yara',
      detail: 'Cece Yara child helpline. Protection for a child in danger.',
      actions: [
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 0800 800 8001',
          target: 'tel:08008008001',
          announcement:
              'Dial 0800 800 8001 from your phone. LifeNest does not place the call.',
        ),
        CrisisDestinationAction(
          kind: CrisisDestinationKind.open,
          label: 'Open Cece Yara',
          target: 'https://ceceyara.org',
          announcement:
              'Open https://ceceyara.org in your browser. LifeNest does not open it from here.',
        ),
      ],
    ),
    CrisisDestination(
      id: 'naptip',
      name: 'NAPTIP',
      detail:
          'National Agency for the Prohibition of Trafficking in Persons. Published trafficking hotline.',
      actions: [
        CrisisDestinationAction(
          kind: CrisisDestinationKind.dial,
          label: 'Dial 0703 0000 203',
          target: 'tel:07030000203',
          announcement:
              'Dial 0703 0000 203 from your phone. LifeNest does not place the call.',
        ),
      ],
    ),
  ];

  Future<CrisisEscalationResult> escalate({String note = ''}) async {
    final content = note.trim().isEmpty
        ? 'Member opened crisis support and asked for a review flag.'
        : note.trim();
    final client = _client;
    if (client != null) {
      try {
        final response = await client.post(
          LifeNestApiEndpoints.aiTriageDanger,
          body: {'content': content, 'outputType': 'triage', 'language': 'en'},
        );
        return CrisisEscalationResult.fromTriage(ApiJson.map(response.body));
      } catch (_) {
        try {
          final response = await client.post(
            LifeNestApiEndpoints.moderationAnalyze,
            body: {'content': 'Crisis support escalation\n$content'},
          );
          return CrisisEscalationResult.fromModeration(
            ApiJson.map(response.body),
          );
        } catch (_) {
          return _rejectedByNest();
        }
      }
    }
    return _unavailable();
  }

  CrisisEscalationResult _rejectedByNest() {
    return const CrisisEscalationResult(
      channel: CrisisEscalationChannel.rejected,
      summary: 'The review flag was not saved. Nest did not accept it.',
      escalationRequired: false,
      emergencyDetected: false,
    );
  }

  CrisisEscalationResult _unavailable() {
    return const CrisisEscalationResult(
      channel: CrisisEscalationChannel.local,
      summary: 'No review service is connected. This flag was not sent.',
      escalationRequired: false,
      emergencyDetected: false,
    );
  }
}
