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
  bool _isMarkingAllRead = false;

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
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          if (widget.repository != null)
            IconButton(
              tooltip: 'Mark all notifications read',
              onPressed: _isMarkingAllRead ? null : _markAllRead,
              icon: _isMarkingAllRead
                  ? const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.done_all),
            ),
        ],
      ),
      body: widget.repository == null
          ? const _StaticNotificationsFallback()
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
                    );
                  },
                );
              },
            ),
    );
  }

  Future<void> _markAllRead() async {
    final repository = widget.repository;
    if (repository == null || _isMarkingAllRead) {
      return;
    }

    setState(() {
      _isMarkingAllRead = true;
    });

    try {
      await repository.markAllRead(userId: widget.userId);
      if (!mounted) {
        return;
      }

      setState(() {
        _isMarkingAllRead = false;
        _load();
      });
    } catch (_) {
      if (!mounted) {
        return;
      }

      setState(() {
        _isMarkingAllRead = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not mark notifications read. Try again soon.'),
        ),
      );
    }
  }
}

class _StaticNotificationsFallback extends StatelessWidget {
  const _StaticNotificationsFallback();

  @override
  Widget build(BuildContext context) {
    return const _InboxStateMessage(
      title: 'Notification inbox unavailable',
      body:
          'Connect to your LifeNest account to refresh durable in-app notifications.',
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
  const _NotificationTile({required this.notification});

  final LifeNestNotification notification;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final routePath = _notificationRoute(notification);
    final chips = <Widget>[
      if (notification.isUnread)
        const _NotificationChip(
          label: 'Unread',
          icon: Icons.markunread_outlined,
        )
      else if (notification.isRead)
        const _NotificationChip(label: 'Read', icon: Icons.done_all),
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
      onTap: routePath == null
          ? null
          : () {
              Navigator.of(context).pushNamed(routePath);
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
      trailing: routePath == null ? null : const Icon(Icons.chevron_right_rounded),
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

String? _notificationRoute(LifeNestNotification notification) {
  if (notification.creatorActionTag != null) {
    return '/creator/studio';
  }

  final type = notification.type.toLowerCase();
  final tags = notification.tags.map((tag) => tag.toLowerCase()).toList(growable: false);

  if (notification.isSafetyCritical || type.contains('moderation') || tags.contains('medical_safety')) {
    return '/moderation?status=medical_escalated';
  }

  if (type.contains('support') || tags.contains('support')) {
    return '/support/groups';
  }

  if (type.contains('consult')) {
    return '/consultations';
  }

  if (type.contains('wallet') || tags.contains('payment')) {
    return '/wallet';
  }

  if (type.contains('hospital') || tags.contains('hospital')) {
    return '/medical/provider-marketplace';
  }

  return null;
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
