import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/medsphere/medsphere.dart';

class _LiveMedSphereRepository extends MedSphereRepository {
  _LiveMedSphereRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<MedSphereHomeSnapshot> fetchHome() async =>
      MedSphereHomeSnapshot.demo().asLive();
}

class _FailingMedSphereRepository extends MedSphereRepository {
  _FailingMedSphereRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<MedSphereHomeSnapshot> fetchHome() async =>
      throw StateError('offline in test');
}

Future<void> _pump(WidgetTester tester, Widget child) {
  tester.view.physicalSize = const Size(1200, 4000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
  return tester.pumpWidget(MaterialApp(home: child));
}

void main() {
  group('MedSphereHomeScreen', () {
    testWidgets('renders the bundled seed without a repository', (
      tester,
    ) async {
      await _pump(tester, const MedSphereHomeScreen());

      expect(find.text('MedSphere'), findsOneWidget);
      expect(find.text('Healthcare Professionals'), findsOneWidget);
      expect(find.text('Your care, organized'), findsOneWidget);
      expect(find.text('Telemedicine consults'), findsOneWidget);
      expect(find.text('Dr. Kemi Adebayo'), findsOneWidget);
      expect(find.text('Civic Care Hospital'), findsOneWidget);

      expect(find.text('Live'), findsNothing);
      expect(find.text('Offline'), findsNothing);
    });

    testWidgets('shows a live banner when the repository returns data', (
      tester,
    ) async {
      await _pump(
        tester,
        MedSphereHomeScreen(repository: _LiveMedSphereRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Live'), findsOneWidget);
      expect(find.text('Your care, organized'), findsOneWidget);
    });

    testWidgets('falls back to offline seed when the repository fails', (
      tester,
    ) async {
      await _pump(
        tester,
        MedSphereHomeScreen(repository: _FailingMedSphereRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Offline'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
      expect(find.text('Telemedicine consults'), findsOneWidget);
    });

    testWidgets('invokes interaction callbacks', (tester) async {
      MedSphereService? openedService;
      MedSphereSpecialist? openedSpecialist;
      MedSphereFacility? openedFacility;
      var bookings = 0;

      await _pump(
        tester,
        MedSphereHomeScreen(
          onOpenService: (service) => openedService = service,
          onOpenSpecialist: (specialist) => openedSpecialist = specialist,
          onOpenFacility: (facility) => openedFacility = facility,
          onBookConsultation: () => bookings++,
        ),
      );

      await tester.tap(find.text('Book / join consultation'));
      expect(bookings, 1);

      await tester.ensureVisible(find.text('Telemedicine consults'));
      await tester.tap(find.text('Telemedicine consults'));
      expect(openedService?.id, 'service-telemedicine');

      await tester.ensureVisible(find.text('Dr. Kemi Adebayo'));
      await tester.tap(find.text('Dr. Kemi Adebayo'));
      expect(openedSpecialist?.id, 'specialist-adebayo');

      await tester.ensureVisible(find.text('Civic Care Hospital'));
      await tester.tap(find.text('Civic Care Hospital'));
      expect(openedFacility?.id, 'facility-civic-care');
    });
  });
}
