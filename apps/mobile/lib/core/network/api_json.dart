class ApiJson {
  const ApiJson._();

  static Map<String, Object?> map(Object? value) {
    if (value is Map<String, Object?>) {
      return value;
    }

    if (value is Map) {
      return Map<String, Object?>.unmodifiable(
        value.map((key, item) => MapEntry(key.toString(), item)),
      );
    }

    return const <String, Object?>{};
  }

  static List<Map<String, Object?>> mapList(Object? value) {
    if (value is! Iterable) {
      return const <Map<String, Object?>>[];
    }

    return List<Map<String, Object?>>.unmodifiable(value.map(map));
  }

  static List<String> stringList(Object? value) {
    if (value is! Iterable) {
      return const <String>[];
    }

    return List<String>.unmodifiable(
      value.where((item) => item != null).map((item) => item.toString()),
    );
  }

  static String stringValue(Object? value, [String fallback = '']) {
    if (value == null) {
      return fallback;
    }

    return value.toString();
  }

  static String? optionalString(Object? value) {
    if (value == null) {
      return null;
    }

    final text = value.toString();
    return text.isEmpty ? null : text;
  }

  static int intValue(Object? value, [int fallback = 0]) {
    if (value is int) {
      return value;
    }

    if (value is num) {
      return value.round();
    }

    return int.tryParse(value?.toString() ?? '') ?? fallback;
  }

  static double doubleValue(Object? value, [double fallback = 0]) {
    if (value is num) {
      return value.toDouble();
    }

    return double.tryParse(value?.toString() ?? '') ?? fallback;
  }

  static double? optionalDouble(Object? value) {
    if (value == null) {
      return null;
    }

    if (value is num) {
      return value.toDouble();
    }

    return double.tryParse(value.toString());
  }

  static bool boolValue(Object? value, [bool fallback = false]) {
    if (value is bool) {
      return value;
    }

    if (value is num) {
      return value != 0;
    }

    if (value is String) {
      final normalized = value.toLowerCase();
      if (normalized == 'true') {
        return true;
      }
      if (normalized == 'false') {
        return false;
      }
    }

    return fallback;
  }

  static Map<String, Object?>? optionalMap(Object? value) {
    if (value == null) {
      return null;
    }

    return map(value);
  }
}
