import '../../core/navigation/lifenest_route_registry.dart';

/// Screen ids and paths taken from [LifeNestUiRouteRegistry].
abstract final class ShellRoutes {
  static const launch = 'S001';
  static const welcome = 'S002';
  static const signIn = 'S003';
  static const createAccount = 'S004';
  static const verifyContact = 'S005';
  static const passwordRecovery = 'S006';
  static const home = 'S009';
  static const search = 'S010';
  static const deepLinkFallback = 'S012';
  static const moderatorQueue = 'S037';
  static const payouts = 'S051';
  static const verificationSubmit = 'S069';
  static const verificationAppeal = 'S070';
  static const crisisSupport = 'S071';
  static const reportContent = 'S072';
  static const moderationCase = 'S073';
  static const admin = 'S074';
  static const analytics = 'S075';
  static const settings = 'S077';

  static String? path(
    String screenId, {
    Map<String, String> parameters = const {},
  }) {
    for (final route in LifeNestUiRouteRegistry.routes) {
      if (route.screenId != screenId) {
        continue;
      }
      var location = route.path;
      final names = RegExp(r':([A-Za-z0-9_]+)').allMatches(location);
      for (final match in names) {
        final name = match.group(1)!;
        final value = parameters[name]?.trim() ?? '';
        if (value.isEmpty) {
          return null;
        }
        location = location.replaceAll(':$name', Uri.encodeComponent(value));
      }
      return location;
    }
    return null;
  }
}
