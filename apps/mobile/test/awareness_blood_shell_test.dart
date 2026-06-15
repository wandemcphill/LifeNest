import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/widgets/lifenest_primitives.dart';
import 'package:lifenest_mobile/features/awareness/data/awareness_repository.dart';
import 'package:lifenest_mobile/features/awareness/ui/awareness_blood_shell.dart';

void main() {
  Finder mainScroll() {
    return find
        .byWidgetPredicate(
          (widget) =>
              widget is Scrollable &&
              (widget.axisDirection == AxisDirection.down ||
                  widget.axisDirection == AxisDirection.up),
        )
        .first;
  }

  Finder semanticsLabelContaining(String labelPart) {
    return find.byWidgetPredicate(
      (widget) =>
          widget is Semantics &&
          (widget.properties.label ?? '').contains(labelPart),
    );
  }

  testWidgets('awareness blood shell renders campaign and donor safety states', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(800, 1000));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(const MaterialApp(home: AwarenessBloodShell()));

    expect(find.text('Community health campaigns'), findsOneWidget);
    expect(find.text('Know Your Status'), findsOneWidget);
    expect(find.text('Community Support'), findsOneWidget);
    expect(find.text('Community support'), findsOneWidget);
    expect(find.text('NestPulse support'), findsOneWidget);
    expect(find.text('Low-bandwidth safe'), findsOneWidget);
    expect(
      find.text(
        'Misinformation amplification blocked. Donor privacy stays contact consent required.',
      ),
      findsOneWidget,
    );
    await tester.scrollUntilVisible(
      find.text('O+ donors needed'),
      320,
      scrollable: mainScroll(),
    );
    expect(find.text('O+ donors needed'), findsOneWidget);
    expect(
      find.text(
        'LifeNest never decides clinical eligibility. Donor pledges require contact consent and final screening by verified blood-bank staff.',
      ),
      findsOneWidget,
    );
    expect(find.text('Pledge as available donor'), findsOneWidget);

    final pledgeButton = find.widgetWithText(
      LifeNestButton,
      'Pledge as available donor',
    );
    await tester.drag(mainScroll(), const Offset(0, -260));
    await tester.pump();
    await tester.tap(pledgeButton);
    await tester.pump();

    expect(find.text('Pledge received'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Social Impact'),
      320,
      scrollable: mainScroll(),
    );
    expect(find.text('Social Impact'), findsOneWidget);
    expect(find.text('Social outcomes'), findsOneWidget);
    expect(
      semanticsLabelContaining('Community support panel. 18.4K'),
      findsOneWidget,
    );
    expect(
      semanticsLabelContaining('Social impact summary. 1666 lives touched'),
      findsOneWidget,
    );
  });

  testWidgets('awareness blood shell hydrates from repository data', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(800, 1000));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(
      MaterialApp(
        home: AwarenessBloodShell(
          repository: _FakeAwarenessRepository(
            snapshot: _awarenessSnapshot(
              campaignTitle: 'Clinic blood drive',
              bloodType: 'AB-',
            ),
          ),
        ),
      ),
    );
    await tester.pump();

    expect(find.text('Awareness data hydrated'), findsOneWidget);
    expect(find.text('Clinic blood drive'), findsOneWidget);
    expect(
      semanticsLabelContaining(
        'Community support panel. 1.2K community supporters, 60 NestPulse visibility support',
      ),
      findsOneWidget,
    );
    await tester.scrollUntilVisible(
      find.text('AB- donors needed'),
      320,
      scrollable: mainScroll(),
    );
    expect(find.text('AB- donors needed'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Social outcomes'),
      320,
      scrollable: mainScroll(),
    );
    expect(
      semanticsLabelContaining('Social impact summary. 101 lives touched'),
      findsOneWidget,
    );
    expect(find.text('Know Your Status'), findsNothing);
  });

  testWidgets('awareness blood shell keeps static fallback offline', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(800, 1000));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(
      MaterialApp(
        home: AwarenessBloodShell(
          initialSnapshot: _awarenessSnapshot(
            campaignTitle: 'Cached awareness campaign',
            bloodType: 'O-',
          ),
          repository: _FakeAwarenessRepository(shouldFail: true),
        ),
      ),
    );
    await tester.pump();

    expect(find.text('Offline fallback active'), findsOneWidget);
    expect(find.text('Cached awareness campaign'), findsOneWidget);
    expect(find.text('Low-bandwidth safe'), findsOneWidget);
    expect(
      semanticsLabelContaining('Community support panel. 1.2K'),
      findsOneWidget,
    );
    await tester.scrollUntilVisible(
      find.text('O- donors needed'),
      320,
      scrollable: mainScroll(),
    );
    expect(find.text('O- donors needed'), findsOneWidget);
  });
}

class _FakeAwarenessRepository extends AwarenessRepository {
  _FakeAwarenessRepository({
    AwarenessSnapshot? snapshot,
    this.shouldFail = false,
  }) : snapshot =
           snapshot ??
           _awarenessSnapshot(
             campaignTitle: 'Clinic blood drive',
             bloodType: 'AB-',
           ),
       super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final AwarenessSnapshot snapshot;
  final bool shouldFail;

  @override
  Future<AwarenessSnapshot> fetchSnapshot() async {
    if (shouldFail) {
      throw StateError('offline');
    }

    return snapshot;
  }

  @override
  Future<AwarenessDonorPledgeResult> createDonorPledge(
    CreateAwarenessDonorPledgeInput input,
  ) async {
    return AwarenessDonorPledgeResult(
      accepted: true,
      pledge: AwarenessDonorPledge(
        id: 'pledge-test-001',
        userId: 'anonymous',
        bloodType: input.bloodType,
        city: input.city,
        requestId: input.requestId,
        contactConsent: true,
        status: 'matched_pending_review',
        safetyNote:
            'Pledge received. A verified facility must confirm donor eligibility before donation.',
        createdAt: '2026-05-27T12:00:00.000Z',
      ),
    );
  }
}

AwarenessSnapshot _awarenessSnapshot({
  required String campaignTitle,
  required String bloodType,
}) {
  const impact = AwarenessImpactCounts(
    screening: 77,
    donation: 12,
    appointment: 9,
    education: 400,
    recovery: 3,
    awareness: 1200,
  );

  return AwarenessSnapshot(
    policy: AwarenessPolicy.demo(),
    campaigns: [
      AwarenessCampaign(
        id: 'campaign-test-001',
        title: campaignTitle,
        topic: 'Blood safety',
        status: 'active',
        countryCode: 'NG',
        region: 'Lagos',
        languageCodes: const ['en'],
        summary: 'Facility-screened donor education campaign.',
        safetyLabel:
            'Educational campaign only; verified facilities screen donors.',
        communityAmplifiers: 1200,
        nestPulseAmplification: 60,
        impact: impact,
        createdAt: '2026-05-27T12:00:00.000Z',
      ),
    ],
    impactSummary: const AwarenessImpactSummary(
      generatedAt: '2026-05-27T12:00:00.000Z',
      totalLivesTouched: 101,
      campaigns: 1,
      impact: impact,
    ),
    bloodSummary: AwarenessBloodSummary(
      activeRequests: 1,
      criticalRequests: 1,
      donorPledges: 0,
      neededUnitsByBloodType: {bloodType: 4},
      safetyNote:
          'Blood donation matching is educational and coordination-only until a verified facility screens the donor.',
    ),
    bloodRequests: [
      AwarenessBloodRequest(
        id: 'blood-request-test-001',
        bloodTypes: [bloodType],
        facilityName: 'Test Teaching Hospital',
        city: 'Lagos',
        urgency: 'critical',
        unitsNeeded: 4,
        contactWindow: 'today',
        safetyNote:
            'LifeNest records pledge intent only; facility staff confirm eligibility and appointment timing.',
        createdAt: '2026-05-27T12:00:00.000Z',
      ),
    ],
  );
}
