import 'package:flutter/material.dart';

import '../data/notifications_repository.dart';
import '../models/lifenest_notification.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key, this.repository, this.userId});

  final NotificationsRepository? repository;
  final String? userId;

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  Future<List<LifeNestNotification>>? _notifications;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant NotificationsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.userId != widget.userId) {
      _load();
    }
  }

  void _load() {
    final repository = widget.repository;
    _notifications = repository?.listNotifications(userId: widget.userId);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Notifications')),
      body: widget.repository == null
          ? const _InboxStateMessage(
              title: 'Notifications unavailable',
              body:
                  'The inbox needs a live notifications repository. Fake alerts stay off this path.',
            )
          : FutureBuilder<List<LifeNestNotification>>(
              future: _notifications,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Center(child: CircularProgressIndicator());
                }

                if (snapshot.hasError) {
                  return const _InboxStateMessage(
                    title: 'Notifications are resting',
                    body:
                        'We could not refresh the inbox right now. Your current alerts stay safe.',
                  );
                }

                final notifications =
                    snapshot.data ?? const <LifeNestNotification>[];
                if (notifications.isEmpty) {
                  return const _InboxStateMessage(
                    title: 'No notifications yet',
                    body: 'New updates will appear here when they need you.',
                  );
                }

                return ListView.separated(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  itemCount: notifications.length + 1,
                  separatorBuilder: (context, index) =>
                      const Divider(height: 1),
                  itemBuilder: (context, index) {
                    if (index == 0) {
                      return _NotificationPacingSummary(
                        notifications: notifications,
                      );
                    }

                    return _NotificationTile(
                      notification: notifications[index - 1],
                      repository: widget.repository,
                      onMarkedRead: _load,
                    );
                  },
                );
              },
            ),
    );
  }
}

class _NotificationPacingSummary extends StatelessWidget {
  const _NotificationPacingSummary({required this.notifications});

  final List<LifeNestNotification> notifications;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final quietCount = notifications
        .where((notification) => notification.pacing.quietHours.active)
        .length;
    final deferredCount = notifications
        .where((notification) => notification.isDeferred)
        .length;
    final safetyCount = notifications
        .where((notification) => notification.isSafetyCritical)
        .length;
    final creatorCount = notifications
        .where((notification) => notification.creatorActionTag != null)
        .length;

    return Semantics(
      container: true,
      label:
          'Emotionally paced notification summary with $deferredCount deferred updates, $safetyCount safety critical updates, and $creatorCount creator actions',
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: const Color(0xFFF7FAF8),
            border: Border.all(color: const Color(0xFFCFE7DD)),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      Icons.spa_outlined,
                      color: theme.colorScheme.primary,
                      size: 20,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Emotionally paced inbox',
                        style: theme.textTheme.titleSmall?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  'Quiet updates wait gently; safety and creator economy actions stay visible when they need attention.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _NotificationChip(
                      label: '$quietCount quiet-hour aware',
                      icon: Icons.nightlight_round,
                    ),
                    _NotificationChip(
                      label: '$deferredCount deferred',
                      icon: Icons.schedule,
                    ),
                    _NotificationChip(
                      label: '$safetyCount safety visible',
                      icon: Icons.health_and_safety_outlined,
                      accent: safetyCount > 0 ? Colors.redAccent : null,
                    ),
                    _NotificationChip(
                      label: '$creatorCount creator actions',
                      icon: Icons.workspace_premium_outlined,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _NotificationTile extends StatelessWidget {
  const _NotificationTile({
    required this.notification,
    this.repository,
    this.onMarkedRead,
  });

  final LifeNestNotification notification;
  final NotificationsRepository? repository;
  final VoidCallback? onMarkedRead;

  Future<void> _open(BuildContext context) async {
    final repo = repository;
    if (repo != null &&
        notification.id.isNotEmpty &&
        notification.status != NotificationStatus.read) {
      var delivered = false;
      try {
        await repo.markDelivered(notification.id);
        delivered = true;
      } catch (_) {
        try {
          await repo.markFailed(
            notification.id,
            failureReason: 'delivery_ack_failed',
          );
        } catch (_) {
          // The failure record could not be saved. Do not mark the alert read.
        }
      }
      if (delivered) {
        try {
          await repo.markRead(notification.id);
          onMarkedRead?.call();
        } catch (_) {
          // Delivery was recorded. A missed read ack can be retried later.
        }
      }
    }
    final routeTarget = notification.routeTarget;
    if (routeTarget == null || !context.mounted) {
      return;
    }
    await Navigator.of(context).pushNamed(routeTarget);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final routeTarget = notification.routeTarget;
    final chips = <Widget>[
      if (notification.isDeferred)
        const _NotificationChip(label: 'Deferred', icon: Icons.schedule),
      if (notification.isSafetyCritical)
        const _NotificationChip(
          label: 'Safety critical',
          icon: Icons.priority_high,
          accent: Colors.redAccent,
        )
      else if (notification.priority == NotificationPriority.urgent)
        const _NotificationChip(
          label: 'Urgent',
          icon: Icons.priority_high,
          accent: Colors.deepOrangeAccent,
        )
      else if (notification.priority == NotificationPriority.high)
        const _NotificationChip(
          label: 'High priority',
          icon: Icons.keyboard_double_arrow_up,
        ),
      if (notification.creatorActionLabel case final creatorAction?)
        _NotificationChip(
          label: creatorAction,
          icon: Icons.workspace_premium_outlined,
        ),
    ];
    final quietHoursCopy = _quietHoursCopy(notification);

    return ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
      onTap: routeTarget == null && repository == null
          ? null
          : () {
              _open(context);
            },
      leading: Icon(
        notification.isDeferred
            ? Icons.nightlight_round
            : notification.isUrgent
            ? Icons.notification_important_outlined
            : Icons.notifications_none,
        color: notification.isUrgent
            ? theme.colorScheme.error
            : theme.colorScheme.primary,
      ),
      title: Text(notification.title),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: 6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(notification.body),
            if (chips.isNotEmpty) ...[
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 6, children: chips),
            ],
            if (quietHoursCopy != null) ...[
              const SizedBox(height: 8),
              Text(
                quietHoursCopy,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ],
        ),
      ),
      trailing: routeTarget == null
          ? null
          : const Icon(Icons.chevron_right_rounded),
    );
  }

  static String? _quietHoursCopy(LifeNestNotification notification) {
    if (!notification.pacing.quietHours.active) {
      return null;
    }

    if (notification.pacing.hasSafetyOverride) {
      return 'Quiet hours override: delivered for safety.';
    }

    if (notification.pacing.hasHighPriorityOverride) {
      return 'Quiet hours override: high-priority update sent now.';
    }

    if (notification.isDeferred) {
      final deferUntil = _friendlyInstant(notification.deferUntil);
      return deferUntil == null
          ? 'Quiet hours active: this update is waiting gently.'
          : 'Quiet hours active: waits until $deferUntil.';
    }

    return 'Quiet hours active: non-urgent updates are paced gently.';
  }

  static String? _friendlyInstant(String? value) {
    if (value == null || value.isEmpty) {
      return null;
    }

    final parsed = DateTime.tryParse(value);
    if (parsed == null) {
      return value;
    }

    final utc = parsed.toUtc();
    return '${utc.year.toString().padLeft(4, '0')}-'
        '${utc.month.toString().padLeft(2, '0')}-'
        '${utc.day.toString().padLeft(2, '0')} '
        '${utc.hour.toString().padLeft(2, '0')}:'
        '${utc.minute.toString().padLeft(2, '0')} UTC';
  }
}

class _NotificationChip extends StatelessWidget {
  const _NotificationChip({
    required this.label,
    required this.icon,
    this.accent,
  });

  final String label;
  final IconData icon;
  final Color? accent;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = accent ?? theme.colorScheme.primary;

    return Chip(
      avatar: Icon(icon, size: 16, color: color),
      label: Text(label),
      visualDensity: VisualDensity.compact,
      side: BorderSide(color: color.withValues(alpha: 0.35)),
      backgroundColor: color.withValues(alpha: 0.08),
    );
  }
}

class _InboxStateMessage extends StatelessWidget {
  const _InboxStateMessage({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.notifications_none,
              size: 36,
              color: theme.colorScheme.primary,
            ),
            const SizedBox(height: 12),
            Text(title, style: theme.textTheme.titleMedium),
            const SizedBox(height: 8),
            Text(
              body,
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
