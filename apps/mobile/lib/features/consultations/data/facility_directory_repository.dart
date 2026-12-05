import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import 'care_record_source.dart';

/// Hospitals, laboratories, and pharmacy verifications from the medical routes.
class FacilityDirectoryRepository {
  FacilityDirectoryRepository(this.client);

  final ApiClient client;

  Future<List<FacilityRecord>> listHospitals() async {
    final response = await client.get(LifeNestApiEndpoints.medicalHospitals);
    return _records(response.body, FacilityKind.hospital);
  }

  Future<List<FacilityRecord>> listLaboratories() async {
    final response = await client.get(LifeNestApiEndpoints.medicalLaboratories);
    return _records(response.body, FacilityKind.laboratory);
  }

  Future<List<FacilityRecord>> listPharmacies() async {
    final response = await client.get(
      LifeNestApiEndpoints.medicalPharmacyVerifications,
    );
    return _records(response.body, FacilityKind.pharmacy);
  }

  Future<FacilityDirectorySnapshot> listWithFallback() async {
    final hospitals = await _safe(
      listHospitals,
      FacilityRecord.demoCatalog
          .where((item) => item.kind == FacilityKind.hospital)
          .toList(growable: false),
    );
    final laboratories = await _safe(
      listLaboratories,
      FacilityRecord.demoCatalog
          .where((item) => item.kind == FacilityKind.laboratory)
          .toList(growable: false),
    );
    final pharmacies = await _safe(
      listPharmacies,
      FacilityRecord.demoCatalog
          .where((item) => item.kind == FacilityKind.pharmacy)
          .toList(growable: false),
    );
    final usedDemo = hospitals.usedDemo || laboratories.usedDemo || pharmacies.usedDemo;
    return FacilityDirectorySnapshot(
      facilities: <FacilityRecord>[
        ...hospitals.records,
        ...laboratories.records,
        ...pharmacies.records,
      ],
      source: usedDemo ? CareRecordSource.offlineFallback : CareRecordSource.live,
      fallbackReason: usedDemo ? 'repository_unavailable' : null,
    );
  }

  Future<FacilityRecord> getById(String facilityId, {String? kind}) async {
    final id = facilityId.trim();
    Object? lastError;
    for (final facilityKind in _kindOrder(kind)) {
      try {
        final response = await client.get(_path(facilityKind, id));
        final record = FacilityRecord.fromJson(
          ApiJson.map(response.body),
          kind: facilityKind,
        );
        if (record.id.isNotEmpty) {
          return record.asLive();
        }
      } catch (error) {
        lastError = error;
      }
    }
    if (lastError != null) {
      Error.throwWithStackTrace(
        lastError,
        StackTrace.current,
      );
    }
    throw StateError('Facility not found');
  }

  Future<FacilityRecord> getByIdWithFallback(String facilityId, {String? kind}) async {
    try {
      return await getById(facilityId, kind: kind);
    } catch (_) {
      return FacilityRecord.demoById(facilityId) ??
          FacilityRecord.missing(
            facilityId,
            source: CareRecordSource.offlineFallback,
            fallbackReason: 'repository_unavailable',
          );
    }
  }

  Future<_KindResult> _safe(
    Future<List<FacilityRecord>> Function() load,
    List<FacilityRecord> demo,
  ) async {
    try {
      return _KindResult(await load());
    } catch (_) {
      return _KindResult(demo, usedDemo: true);
    }
  }

  List<FacilityRecord> _records(Object? body, FacilityKind kind) {
    return readApiRecords(body)
        .map((json) => FacilityRecord.fromJson(json, kind: kind))
        .where((item) => item.id.isNotEmpty)
        .toList(growable: false);
  }

  List<FacilityKind> _kindOrder(String? kind) {
    final requested = FacilityKindX.parse(kind);
    if (requested == null) {
      return FacilityKind.values;
    }
    return <FacilityKind>[
      requested,
      for (final item in FacilityKind.values)
        if (item != requested) item,
    ];
  }

  String _path(FacilityKind kind, String id) {
    return switch (kind) {
      FacilityKind.hospital => LifeNestApiEndpoints.medicalHospital(id),
      FacilityKind.laboratory => LifeNestApiEndpoints.medicalLaboratory(id),
      FacilityKind.pharmacy => LifeNestApiEndpoints.medicalPharmacyVerification(id),
    };
  }
}

class _KindResult {
  const _KindResult(this.records, {this.usedDemo = false});

  final List<FacilityRecord> records;
  final bool usedDemo;
}

enum FacilityKind { hospital, laboratory, pharmacy }

extension FacilityKindX on FacilityKind {
  String get label => switch (this) {
    FacilityKind.hospital => 'Hospital',
    FacilityKind.laboratory => 'Laboratory',
    FacilityKind.pharmacy => 'Pharmacy',
  };

  String get wireName => switch (this) {
    FacilityKind.hospital => 'hospital',
    FacilityKind.laboratory => 'laboratory',
    FacilityKind.pharmacy => 'pharmacy',
  };

  static FacilityKind? parse(String? value) {
    final text = value?.trim().toLowerCase() ?? '';
    return switch (text) {
      'hospital' || 'hospitals' => FacilityKind.hospital,
      'laboratory' || 'lab' || 'labs' => FacilityKind.laboratory,
      'pharmacy' || 'pharmacies' => FacilityKind.pharmacy,
      _ => null,
    };
  }
}

class FacilityRecord {
  const FacilityRecord({
    required this.id,
    required this.name,
    required this.kind,
    required this.status,
    required this.offerings,
    required this.found,
    this.address = '',
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final String id;
  final String name;
  final FacilityKind kind;
  final String status;
  final String address;
  final List<String> offerings;
  final bool found;
  final CareRecordSource source;
  final String? fallbackReason;

  String get offeringLine => offerings.isEmpty ? status : offerings.join(', ');

  factory FacilityRecord.fromJson(
    Map<String, Object?> json, {
    required FacilityKind kind,
  }) {
    final id = ApiJson.stringValue(
      json['id'],
      ApiJson.stringValue(json['pharmacyId']),
    );
    final name = ApiJson.stringValue(json['name'], id);
    final offerings = kind == FacilityKind.laboratory
        ? ApiJson.stringList(json['tests'])
        : kind == FacilityKind.pharmacy
        ? ApiJson.stringList(json['nafdacRegistrationNumbers'])
        : ApiJson.stringList(json['services']);
    return FacilityRecord(
      id: id,
      name: name.isEmpty ? kind.label : name,
      kind: kind,
      status: ApiJson.stringValue(
        json['verificationStatus'],
        ApiJson.stringValue(json['status'], 'approved'),
      ),
      address: ApiJson.stringValue(json['address']),
      offerings: offerings,
      found: id.isNotEmpty,
    );
  }

  FacilityRecord asLive() {
    return FacilityRecord(
      id: id,
      name: name,
      kind: kind,
      status: status,
      address: address,
      offerings: offerings,
      found: found,
    );
  }

  static const List<FacilityRecord> demoCatalog = <FacilityRecord>[
    FacilityRecord(
      id: 'hospital-island-clinic',
      name: 'Island Clinic',
      kind: FacilityKind.hospital,
      status: 'approved',
      address: 'Lagos Island',
      offerings: <String>['Outpatient visits', 'Ultrasound'],
      found: true,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
    FacilityRecord(
      id: 'lab-broad-street',
      name: 'Broad Street Laboratory',
      kind: FacilityKind.laboratory,
      status: 'approved',
      address: 'Broad Street, Lagos',
      offerings: <String>['Blood test', 'Sample collection'],
      found: true,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
    FacilityRecord(
      id: 'pharmacy-marina',
      name: 'Marina Pharmacy',
      kind: FacilityKind.pharmacy,
      status: 'approved',
      address: 'Marina, Lagos',
      offerings: <String>['Dispensing counter'],
      found: true,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
  ];

  static FacilityRecord? demoById(String facilityId) {
    return firstMatch(demoCatalog, (item) => item.id == facilityId.trim());
  }

  static FacilityRecord missing(
    String facilityId, {
    required CareRecordSource source,
    String? fallbackReason,
  }) {
    return FacilityRecord(
      id: facilityId,
      name: 'Facility unavailable',
      kind: FacilityKind.hospital,
      status: 'unavailable',
      offerings: const <String>[],
      found: false,
      source: source,
      fallbackReason: fallbackReason,
    );
  }
}

class FacilityDirectorySnapshot {
  const FacilityDirectorySnapshot({
    required this.facilities,
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final List<FacilityRecord> facilities;
  final CareRecordSource source;
  final String? fallbackReason;

  factory FacilityDirectorySnapshot.demo({String reason = 'demo_seed'}) {
    return FacilityDirectorySnapshot(
      facilities: FacilityRecord.demoCatalog,
      source: CareRecordSource.offlineFallback,
      fallbackReason: reason,
    );
  }
}
