import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/features/medical/medical.dart';

void main() {
  testWidgets(
    'provider workspace exposes onboarding, credentials, availability, and dashboard panels',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.build(),
          home: const HealthcareProviderMarketplaceScreen(
            professionalId: 'professional-1',
          ),
        ),
      );

      expect(find.text('Healthcare provider profile'), findsOneWidget);
      expect(find.text('Onboarding and profile editing'), findsOneWidget);
      expect(find.text('Visiting nurse'), findsOneWidget);
      expect(find.text('Remote consultations'), findsOneWidget);
      expect(find.text('Home visits'), findsOneWidget);

      await tester.tap(find.text('Credentials'));
      await tester.pumpAndSettle();

      expect(find.text('Qualification management'), findsOneWidget);
      expect(
        find.text(
          'Credential uploads stay private; public profiles show only safe trust badges.',
        ),
        findsOneWidget,
      );
      expect(find.text('Professional license'), findsOneWidget);
      expect(find.text('Approved badge'), findsOneWidget);

      await tester.tap(find.text('Availability'));
      await tester.pumpAndSettle();

      expect(find.text('Availability setup'), findsOneWidget);
      expect(find.text('Same-day openings'), findsOneWidget);
      expect(find.text('Home visit radius'), findsOneWidget);

      await tester.tap(find.text('Dashboard'));
      await tester.pumpAndSettle();

      expect(find.text('Trust and discovery dashboard'), findsOneWidget);
      expect(
        find.text('Approved search: locked until credentials pass'),
        findsOneWidget,
      );
      expect(find.text('Slot holds'), findsOneWidget);
    },
  );

  testWidgets(
    'provider workspace renders repository loading and success states',
    (tester) async {
      final completer = Completer<HealthcareProviderMarketplaceSnapshot>();
      final repository = _FakeProviderMarketplaceRepository(
        onLoad: () => completer.future,
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.build(),
          home: HealthcareProviderMarketplaceScreen(
            repository: repository,
            professionalId: 'professional-1',
          ),
        ),
      );

      expect(find.text('Loading provider workspace'), findsOneWidget);

      completer.complete(_syncedSnapshot());
      await tester.pumpAndSettle();

      expect(find.text('Workspace synced'), findsOneWidget);
      expect(find.text('approved'), findsOneWidget);
      expect(find.text('Nurse Ada Home Care'), findsNothing);
      expect(find.text('Visiting nurse'), findsOneWidget);
      expect(find.text('License verified'), findsNothing);

      await tester.tap(find.text('Dashboard'));
      await tester.pumpAndSettle();

      expect(find.text('Approved search ready'), findsOneWidget);
      expect(find.text('1 public'), findsOneWidget);
    },
  );

  testWidgets('provider workspace renders repository error with retry', (
    tester,
  ) async {
    final repository = _FakeProviderMarketplaceRepository(
      onLoad: () => throw StateError('offline'),
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: HealthcareProviderMarketplaceScreen(
          repository: repository,
          professionalId: 'professional-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Unable to load provider workspace'), findsWidgets);
    expect(find.text('Retry'), findsWidgets);

    repository.onLoad = () async => _syncedSnapshot();
    await tester.tap(find.text('Retry').first);
    await tester.pumpAndSettle();

    expect(find.text('Workspace synced'), findsOneWidget);
    expect(repository.loadCount, 2);
  });
}

class _FakeProviderMarketplaceRepository
    extends HealthcareProviderMarketplaceRepository {
  _FakeProviderMarketplaceRepository({required this.onLoad})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  Future<HealthcareProviderMarketplaceSnapshot> Function() onLoad;
  int loadCount = 0;

  @override
  Future<HealthcareProviderMarketplaceSnapshot> loadWorkspace(
    String professionalId, {
    HealthcareProviderAvailabilitySlotQuery slotQuery =
        const HealthcareProviderAvailabilitySlotQuery(),
  }) async {
    loadCount += 1;
    return await onLoad();
  }
}

HealthcareProviderMarketplaceSnapshot _syncedSnapshot() {
  return HealthcareProviderMarketplaceSnapshot(
    taxonomy: HealthcareProviderTaxonomy.fallback(),
    profile: HealthcareProviderProfile(
      id: 'professional-1',
      userId: 'provider-1',
      displayName: 'Nurse Ada Home Care',
      role: 'visiting_nurse',
      specialties: const ['elderly_care'],
      languages: const ['en'],
      district: 'Lagos Mainland',
      verificationStatus: 'approved',
      marketplaceProfile: HealthcareProviderMarketplaceProfile.fallback(),
    ),
    availabilityWindows:
        HealthcareProviderMarketplaceSnapshot.fallback().availabilityWindows,
    availabilitySlots:
        HealthcareProviderMarketplaceSnapshot.fallback().availabilitySlots,
  );
}
