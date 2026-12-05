import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/features/health_ai/health_ai.dart';
import 'package:lifenest_mobile/features/health_vault/health_vault.dart';

void main() {
  Future<void> scrollUntilTextVisible(
    WidgetTester tester,
    String text, {
    double delta = 400,
  }) async {
    await tester.scrollUntilVisible(
      find.text(text),
      delta,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
  }

  Future<void> pumpHealthVaultShell(
    WidgetTester tester, {
    HealthVaultRepository? repository,
    HealthVaultSnapshot? initialSnapshot,
    ValueChanged<String>? onInterpretReport,
  }) async {
    tester.view.physicalSize = const Size(390, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: HealthVaultShell(
          initialSnapshot: initialSnapshot ?? HealthVaultSnapshot.demo(),
          repository: repository,
          onInterpretReport: onInterpretReport,
        ),
      ),
    );
    await tester.pump();
  }

  testWidgets('renders Health Vault modes with privacy-safe copy', (
    tester,
  ) async {
    await pumpHealthVaultShell(tester);

    expect(find.byType(HealthVaultShell), findsOneWidget);
    expect(find.text('Health Vault'), findsOneWidget);
    expect(find.text('Education and records only'), findsOneWidget);
    expect(find.text('Vault safeguards'), findsOneWidget);
    expect(find.text('Private by default'), findsOneWidget);
    expect(find.text('Consent required'), findsOneWidget);
    expect(find.text('Report bodies excluded'), findsOneWidget);
    expect(find.text('Non-diagnostic only'), findsOneWidget);
    expect(find.text('Offline fallback'), findsOneWidget);
    expect(find.text('Saved Reels'), findsOneWidget);
    expect(find.text('Blood pressure signs worth checking'), findsOneWidget);
    expect(find.text('education only'), findsOneWidget);
    expect(find.text('consent before sharing'), findsOneWidget);

    await tester.tap(find.text('AI'));
    await tester.pumpAndSettle();
    expect(find.text('Saved AI Explanations'), findsOneWidget);
    expect(find.text('not medical advice'), findsOneWidget);
    expect(find.text('consent before sharing'), findsOneWidget);
    expect(find.text('review suggested'), findsOneWidget);

    await tester.tap(find.text('Reports'));
    await tester.pumpAndSettle();
    expect(find.text('Uploaded Report Metadata'), findsOneWidget);
    expect(find.text('Annual lab report metadata'), findsOneWidget);
    expect(find.text('metadata only'), findsOneWidget);
    expect(find.text('report body excluded'), findsOneWidget);
    expect(find.text('no values stored'), findsOneWidget);
    expect(find.text('diagnostic use off'), findsOneWidget);
    expect(find.text('consent before sharing'), findsOneWidget);
    expect(find.text('Interpret with AI'), findsOneWidget);

    await tester.tap(find.text('Milestones'));
    await tester.pumpAndSettle();
    expect(find.text('Milestones'), findsWidgets);
    expect(find.text('Wellness check booked'), findsOneWidget);
    expect(find.text('private'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('reports tab emits metadata-only AI interpretation route', (
    tester,
  ) async {
    String? openedRoute;

    await pumpHealthVaultShell(
      tester,
      onInterpretReport: (route) {
        openedRoute = route;
      },
    );

    await tester.tap(find.text('Reports'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Interpret with AI'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Interpret with AI'));
    await tester.pump();

    expect(openedRoute, isNotNull);
    expect(openedRoute, startsWith(healthAiReportInterpretationRoutePath));
    expect(openedRoute, contains('reportId=seed-report-annual-labs'));
    expect(openedRoute, contains('sourceLabel=Annual+lab+report+metadata'));
    expect(openedRoute, contains('sourceType=lab_result'));
    expect(openedRoute, contains('fileName=annual-labs.pdf'));
    expect(openedRoute, contains('issuerName=Mainland+Diagnostics'));
    expect(openedRoute, isNot(contains('extracted')));
    expect(openedRoute, isNot(contains('diagnosis')));
    expect(openedRoute, isNot(contains('treatment')));
  });

  testWidgets(
    'report AI interpretation action is disabled when values are stored',
    (tester) async {
      String? openedRoute;

      await pumpHealthVaultShell(
        tester,
        initialSnapshot: _healthVaultSnapshotWithReport(
          report: _healthVaultReport(
            contentStored: true,
            extractedValuesStored: true,
            diagnosticUseAllowed: true,
          ),
        ),
        onInterpretReport: (route) {
          openedRoute = route;
        },
      );

      await tester.tap(find.text('Reports'));
      await tester.pumpAndSettle();

      final button = tester.widget<FilledButton>(
        find.widgetWithText(FilledButton, 'Interpret with AI'),
      );
      expect(button.onPressed, isNull);
      expect(openedRoute, isNull);
    },
  );

  test('parses Health Vault snapshot without report bodies', () {
    final snapshot = HealthVaultSnapshot.fromJson({
      'generatedAt': '2026-05-27T00:00:00.000Z',
      'policy': {
        'classification': 'health_sensitive',
        'persistence': 'in_memory_until_restart',
        'defaultVisibility': 'private',
        'fileBodiesStored': false,
        'extractedReportValuesStored': false,
        'diagnosticUseAllowed': false,
        'sharingRequiresExplicitConsent': true,
      },
      'safety': {
        'diagnosticLanguageAllowed': false,
        'emergencyUseAllowed': false,
        'aiExplanationsRequireConfidenceLabel': true,
        'professionalEscalationCopy': 'Contact a qualified professional.',
      },
      'counts': {
        'savedReels': 0,
        'savedAiExplanations': 0,
        'reportMetadataEntries': 1,
        'milestones': 0,
      },
      'savedReels': [],
      'savedAiExplanations': [],
      'reportMetadataEntries': [
        {
          'id': 'report_1',
          'displayName': 'Metadata only report',
          'reportKind': 'lab_result',
          'uploadedAt': '2026-05-27T00:00:00.000Z',
          'status': 'metadata_only',
          'file': {
            'fileName': 'report.pdf',
            'mimeType': 'application/pdf',
            'fileSizeBytes': 1024,
          },
          'contentStored': false,
          'extractedValuesStored': false,
          'fileBody': 'ignored raw file content',
          'rawText': 'ignored report text',
          'extractedValues': {'hemoglobin': 'ignored value'},
          'privacy': {
            'visibility': 'private',
            'containsPhi': true,
            'shareableByDefault': false,
            'diagnosticUseAllowed': false,
          },
        },
      ],
      'milestones': [],
    });

    expect(snapshot.policy.diagnosticUseAllowed, isFalse);
    expect(snapshot.policy.fileBodiesStored, isFalse);
    expect(snapshot.policy.privateByDefault, isTrue);
    expect(snapshot.policy.reportBodiesExcluded, isTrue);
    expect(snapshot.policy.reportValuesExcluded, isTrue);
    expect(snapshot.policy.nonDiagnosticOnly, isTrue);
    expect(snapshot.keepsReportBodiesOutOfSnapshots, isTrue);
    expect(snapshot.nonDiagnosticUseOnly, isTrue);
    expect(snapshot.reportMetadataEntries.single.contentStored, isFalse);
    expect(
      snapshot.reportMetadataEntries.single.extractedValuesStored,
      isFalse,
    );
    expect(snapshot.reportMetadataEntries.single.storesOnlyMetadata, isTrue);
    expect(
      snapshot
          .reportMetadataEntries
          .single
          .canRequestNonDiagnosticInterpretation,
      isTrue,
    );
    expect(snapshot.reportMetadataEntries.single.storageLabel, 'metadata only');
    expect(
      snapshot.reportMetadataEntries.single.diagnosticLabel,
      'diagnostic use off',
    );
    expect(
      snapshot.reportMetadataEntries.single.privacy.shareableByDefault,
      isFalse,
    );
    expect(
      snapshot
          .reportMetadataEntries
          .single
          .privacy
          .requiresConsentBeforeSharing,
      isTrue,
    );
  });

  test('report metadata input serializes no file body or values', () {
    final json = const CreateReportMetadataInput(
      displayName: 'Annual lab report metadata',
      reportKind: 'lab_result',
      fileName: 'annual-labs.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 184320,
      issuerName: 'Mainland Diagnostics',
      documentDate: '2026-05-08T00:00:00.000Z',
    ).toJson();

    expect(json['displayName'], 'Annual lab report metadata');
    expect(json['fileName'], 'annual-labs.pdf');
    expect(json['fileSizeBytes'], 184320);
    expect(json.containsKey('fileBody'), isFalse);
    expect(json.containsKey('rawText'), isFalse);
    expect(json.containsKey('content'), isFalse);
    expect(json.containsKey('extractedValues'), isFalse);
    expect(json.containsKey('diagnosis'), isFalse);
    expect(json.containsKey('treatment'), isFalse);
  });

  test(
    'Health Vault repository reuses cached private snapshot while offline',
    () async {
      final repository = _FlakyHealthVaultRepository(
        snapshot: _healthVaultSnapshot(title: 'Cached repository reel'),
      );

      final live = await repository.fetchSnapshotWithFallback();
      final cached = await repository.fetchSnapshotWithFallback();

      expect(live.reliability, HealthVaultSnapshotReliability.live);
      expect(cached.isCached, isTrue);
      expect(cached.usesOfflineResilience, isTrue);
      expect(cached.fallbackReason, 'repository_unavailable');
      expect(cached.savedReels.single.title, 'Cached repository reel');
      expect(cached.policy.fileBodiesStored, isFalse);
      expect(cached.policy.diagnosticUseAllowed, isFalse);
    },
  );

  testWidgets('hydrates Health Vault from repository data', (tester) async {
    await pumpHealthVaultShell(
      tester,
      repository: _FakeHealthVaultRepository(
        snapshot: _healthVaultSnapshot(title: 'Repository saved reel'),
      ),
    );
    await tester.pump();

    expect(find.text('Vault data hydrated'), findsOneWidget);
    expect(find.text('Live data cached'), findsOneWidget);
    await scrollUntilTextVisible(tester, 'Repository saved reel');
    expect(find.text('Repository saved reel'), findsOneWidget);
    expect(find.text('Blood pressure signs worth checking'), findsNothing);
  });

  testWidgets('keeps Health Vault fallback visible while offline', (
    tester,
  ) async {
    await pumpHealthVaultShell(
      tester,
      initialSnapshot: _healthVaultSnapshot(title: 'Cached saved reel'),
      repository: _FakeHealthVaultRepository(shouldFail: true),
    );
    await tester.pumpAndSettle();

    expect(find.text('Offline fallback active'), findsOneWidget);
    await scrollUntilTextVisible(tester, 'Cached saved reel');
    expect(find.text('Cached saved reel'), findsOneWidget);
  });

  testWidgets('shows an unavailable state when the repository fails cold', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: HealthVaultShell(
          repository: _FakeHealthVaultRepository(shouldFail: true),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Health Vault unavailable'), findsOneWidget);
    expect(find.text('The vault could not be loaded.'), findsOneWidget);
    expect(find.text('Blood pressure signs worth checking'), findsNothing);
  });

  testWidgets('shows cached Health Vault snapshot before initial fallback', (
    tester,
  ) async {
    await pumpHealthVaultShell(
      tester,
      initialSnapshot: _healthVaultSnapshot(title: 'Initial fallback reel'),
      repository: _FlakyHealthVaultRepository(
        snapshot: _healthVaultSnapshot(title: 'Previously hydrated reel'),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Vault data hydrated'), findsOneWidget);
    await scrollUntilTextVisible(tester, 'Previously hydrated reel');
    expect(find.text('Previously hydrated reel'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpAndSettle();

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: HealthVaultShell(
          initialSnapshot: _healthVaultSnapshot(title: 'Initial fallback reel'),
          repository: _FlakyHealthVaultRepository.seededOffline(
            snapshot: _healthVaultSnapshot(title: 'Previously hydrated reel'),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Cached Health Vault snapshot'), findsOneWidget);
    expect(find.text('Cached snapshot'), findsOneWidget);
    await scrollUntilTextVisible(tester, 'Previously hydrated reel');
    expect(find.text('Previously hydrated reel'), findsOneWidget);
    expect(find.text('Initial fallback reel'), findsNothing);
  });
}

class _FakeHealthVaultRepository extends HealthVaultRepository {
  _FakeHealthVaultRepository({
    HealthVaultSnapshot? snapshot,
    this.shouldFail = false,
  }) : snapshot =
           snapshot ?? _healthVaultSnapshot(title: 'Repository saved reel'),
       super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final HealthVaultSnapshot snapshot;
  final bool shouldFail;

  @override
  Future<HealthVaultSnapshot> fetchSnapshot() async {
    if (shouldFail) {
      throw StateError('offline');
    }

    return snapshot;
  }
}

class _FlakyHealthVaultRepository extends HealthVaultRepository {
  _FlakyHealthVaultRepository({required this.snapshot})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  _FlakyHealthVaultRepository.seededOffline({required this.snapshot})
    : attempts = 1,
      super(
        ApiClient(baseUri: Uri.parse('http://localhost/api')),
        cache: HealthVaultSnapshotCache()..write(snapshot),
      );

  final HealthVaultSnapshot snapshot;
  int attempts = 0;

  @override
  Future<HealthVaultSnapshot> fetchSnapshot() async {
    attempts += 1;
    if (attempts > 1) {
      throw StateError('offline');
    }

    return snapshot;
  }
}

HealthVaultSnapshot _healthVaultSnapshotWithReport({
  required HealthVaultReportMetadataEntry report,
}) {
  final demo = HealthVaultSnapshot.demo();

  return HealthVaultSnapshot(
    generatedAt: '2026-05-27T12:00:00.000Z',
    policy: demo.policy,
    safety: demo.safety,
    counts: const HealthVaultCounts(
      savedReels: 0,
      savedAiExplanations: 0,
      reportMetadataEntries: 1,
      milestones: 0,
    ),
    savedReels: const [],
    savedAiExplanations: const [],
    reportMetadataEntries: [report],
    milestones: const [],
  );
}

HealthVaultReportMetadataEntry _healthVaultReport({
  bool contentStored = false,
  bool extractedValuesStored = false,
  bool diagnosticUseAllowed = false,
}) {
  return HealthVaultReportMetadataEntry(
    id: 'unsafe-report',
    displayName: 'Stored values report metadata',
    reportKind: 'lab_result',
    issuerName: 'Storage Diagnostics',
    documentDate: '2026-05-08T00:00:00.000Z',
    uploadedAt: '2026-05-22T10:15:00.000Z',
    status: 'metadata_only',
    file: const HealthVaultReportFileMetadata(
      fileName: 'stored-values.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 184320,
      checksum: null,
    ),
    contentStored: contentStored,
    extractedValuesStored: extractedValuesStored,
    privacy: HealthVaultRecordPrivacy(
      visibility: 'private',
      containsPhi: true,
      shareableByDefault: false,
      diagnosticUseAllowed: diagnosticUseAllowed,
    ),
  );
}

HealthVaultSnapshot _healthVaultSnapshot({required String title}) {
  final demo = HealthVaultSnapshot.demo();

  return HealthVaultSnapshot(
    generatedAt: '2026-05-27T12:00:00.000Z',
    policy: demo.policy,
    safety: demo.safety,
    counts: const HealthVaultCounts(
      savedReels: 1,
      savedAiExplanations: 0,
      reportMetadataEntries: 0,
      milestones: 0,
    ),
    savedReels: [
      HealthVaultSavedReel(
        id: 'repo-reel-001',
        reelId: 'reel-repo-001',
        title: title,
        creatorName: 'Repository Creator',
        district: 'medsphere',
        tags: const ['repository', 'education'],
        savedAt: '2026-05-27T12:00:00.000Z',
        source: 'nestreel',
        safetyLabel: 'education_only',
        privacy: const HealthVaultRecordPrivacy(
          visibility: 'private',
          containsPhi: false,
          shareableByDefault: false,
          diagnosticUseAllowed: false,
        ),
      ),
    ],
    savedAiExplanations: const [],
    reportMetadataEntries: const [],
    milestones: const [],
  );
}
