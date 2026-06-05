import 'data/notifications_repository.dart';
import 'screens/notifications_screen.dart';

class NotificationScreen extends NotificationsScreen {
  const NotificationScreen({
    super.key,
    NotificationsRepository? repository,
    super.userId,
  }) : super(repository: repository);
}
