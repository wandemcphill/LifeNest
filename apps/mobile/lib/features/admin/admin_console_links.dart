/// Admin console origin. Release builds pass
/// `--dart-define=LIFENEST_ADMIN_CONSOLE_URL=...`.
/// An empty value means the console link is not configured.
const lifenestAdminConsoleBaseUrl = String.fromEnvironment(
  'LIFENEST_ADMIN_CONSOLE_URL',
  defaultValue: '',
);

const adminConsoleModerationPath = '/moderation';
const adminConsoleVerificationsPath = '/verifications';
const adminConsoleProtectedTransactionsPath = '/protected-transactions';
const adminConsoleHospitalsPath = '/hospitals';
const adminConsoleFinancePath = '/finance';
const adminConsoleRoomsPath = '/rooms';
const adminConsoleEscalationsPath = '/escalations';
const adminConsoleReportsPath = '/reports';

/// Honest operator copy when the console origin is missing or loopback.
const adminConsoleLinkUnavailableMessage =
    'Admin console link is not configured.';

bool adminConsoleBaseUrlIsShareable(String baseUrl) {
  final uri = Uri.tryParse(baseUrl.trim());
  if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
    return false;
  }
  if (uri.scheme != 'http' && uri.scheme != 'https') {
    return false;
  }
  return !_loopbackHost(uri.host);
}

/// Returns a console URL only when [baseUrl] is a non-loopback http(s) origin.
String? adminConsoleLink(
  String path, {
  String baseUrl = lifenestAdminConsoleBaseUrl,
}) {
  if (!adminConsoleBaseUrlIsShareable(baseUrl)) {
    return null;
  }
  final root = baseUrl.trim().replaceAll(RegExp(r'/+$'), '');
  final suffix = path.startsWith('/') ? path : '/$path';
  return '$root$suffix';
}

bool _loopbackHost(String host) {
  final normalized = host.toLowerCase();
  if (normalized == 'localhost' ||
      normalized == '0.0.0.0' ||
      normalized == '::1' ||
      normalized == '[::1]') {
    return true;
  }
  return normalized.startsWith('127.');
}
