import '../../../core/network/api_json.dart';

enum CareRecordSource { live, offlineFallback }

extension CareRecordSourceText on CareRecordSource {
  bool get isOffline => this == CareRecordSource.offlineFallback;

  String get label => isOffline ? 'Sample records' : 'Live records';

  String get detail => isOffline
      ? 'Showing bundled samples because the live records could not be loaded.'
      : 'Loaded from LifeNest.';
}

/// Reads a JSON list, a wrapped list, or a single object with an id.
List<Map<String, Object?>> readApiRecords(Object? body) {
  if (body is List) {
    return ApiJson.mapList(body);
  }

  final map = ApiJson.map(body);
  const keys = <String>[
    'items',
    'data',
    'results',
    'sections',
    'consultations',
    'prescriptions',
    'professionals',
    'hospitals',
    'laboratories',
    'pharmacies',
    'slots',
    'facilities',
  ];
  for (final key in keys) {
    final value = map[key];
    if (value is List) {
      return ApiJson.mapList(value);
    }
  }
  if (map.containsKey('id') || map.containsKey('name')) {
    return <Map<String, Object?>>[map];
  }
  return const <Map<String, Object?>>[];
}

T? firstMatch<T>(Iterable<T> items, bool Function(T item) test) {
  for (final item in items) {
    if (test(item)) {
      return item;
    }
  }
  return null;
}
