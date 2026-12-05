/// Admin console origin. Override with `--dart-define=LIFENEST_ADMIN_CONSOLE_URL=...`.
const lifenestAdminConsoleBaseUrl = String.fromEnvironment(
  'LIFENEST_ADMIN_CONSOLE_URL',
  defaultValue: 'http://localhost:3010',
);

const adminConsoleModerationPath = '/moderation';
const adminConsoleVerificationsPath = '/verifications';
const adminConsoleProtectedTransactionsPath = '/protected-transactions';
const adminConsoleHospitalsPath = '/hospitals';

String adminConsoleLink(
  String path, {
  String baseUrl = lifenestAdminConsoleBaseUrl,
}) {
  final root = baseUrl.trim().replaceAll(RegExp(r'/+$'), '');
  final suffix = path.startsWith('/') ? path : '/$path';
  return '$root$suffix';
}
