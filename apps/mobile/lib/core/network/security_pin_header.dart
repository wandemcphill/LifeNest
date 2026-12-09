const securityPinHeaderName = 'x-lifenest-pin';

/// Header for a protected action.
///
/// Empty input sends no header. Any other value must be four digits.
/// The PIN itself is not included in the error.
Map<String, String>? securityPinHeaders(String? pin) {
  final value = pin?.trim() ?? '';
  if (value.isEmpty) {
    return null;
  }
  if (!RegExp(r'^\d{4}$').hasMatch(value)) {
    throw const FormatException('Security PIN must be 4 digits.');
  }
  return <String, String>{securityPinHeaderName: value};
}
