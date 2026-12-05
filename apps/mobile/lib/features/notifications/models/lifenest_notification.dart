import '../../../core/network/api_json.dart';

enum NotificationPriority {
  low('low'),
  normal('normal'),
  high('high'),
  urgent('urgent');

  final String wireName;

  const NotificationPriority(this.wireName);

  static NotificationPriority fromJson(Object? value) {
    final name = value?.toString();
    return NotificationPriority.values.firstWhere(
      (priority) => priority.wireName == name,
      orElse: () => NotificationPriority.normal,
    );
  }

  String get label {
    return switch (this) {
      NotificationPriority.low => 'Low priority',
      NotificationPriority.normal => 'Normal',
      NotificationPriority.high => 'High priority',
      NotificationPriority.urgent => 'Urgent',
    };
  }
}

enum NotificationDeferPolicy {
  sendImmediately('send_immediately'),
  respectQuietHours('respect_quiet_hours'),
  deferUnlessHighPriority('defer_unless_high_priority'),
  deferUnlessSafetyCritical('defer_unless_safety_critical');

  final String wireName;

  const NotificationDeferPolicy(this.wireName);

  static NotificationDeferPolicy fromJson(Object? value) {
    final name = value?.toString();
    return NotificationDeferPolicy.values.firstWhere(
      (policy) => policy.wireName == name,
      orElse: () => NotificationDeferPolicy.respectQuietHours,
    );
  }
}

enum NotificationSafetyOverrideReason {
  safetyCritical('safety_critical'),
  highPriority('high_priority');

  final String wireName;

  const NotificationSafetyOverrideReason(this.wireName);

  static NotificationSafetyOverrideReason? fromJson(Object? value) {
    final name = value?.toString();
    for (final reason in NotificationSafetyOverrideReason.values) {
      if (reason.wireName == name) {
        return reason;
      }
    }

    return null;
  }
}

enum NotificationStatus {
  queued('queued'),
  delivered('delivered'),
  read('read'),
  failed('failed');

  final String wireName;

  const NotificationStatus(this.wireName);

  static NotificationStatus fromJson(Object? value) {
    final name = value?.toString();
    return NotificationStatus.values.firstWhere(
      (status) => status.wireName == name,
      orElse: () => NotificationStatus.queued,
    );
  }
}

class NotificationQuietHours {
  final bool active;
  final String? startsAt;
  final String? endsAt;
  final String? timezone;

  const NotificationQuietHours({
    required this.active,
    this.startsAt,
    this.endsAt,
    this.timezone,
  });

  factory NotificationQuietHours.fromJson(Object? value) {
    final json = ApiJson.map(value);
    return NotificationQuietHours(
      active: ApiJson.boolValue(json['active']),
      startsAt: ApiJson.optionalString(json['startsAt']),
      endsAt: ApiJson.optionalString(json['endsAt']),
      timezone: ApiJson.optionalString(json['timezone']),
    );
  }
}

class NotificationPacing {
  final NotificationPriority priority;
  final bool safetyCritical;
  final NotificationDeferPolicy deferPolicy;
  final NotificationQuietHours quietHours;
  final bool deferred;
  final String? deferUntil;
  final NotificationSafetyOverrideReason? overrideReason;

  const NotificationPacing({
    required this.priority,
    required this.safetyCritical,
    required this.deferPolicy,
    required this.quietHours,
    required this.deferred,
    this.deferUntil,
    this.overrideReason,
  });

  factory NotificationPacing.fromJson(
    Object? value, {
    required NotificationPriority fallbackPriority,
    required bool fallbackSafetyCritical,
  }) {
    final json = ApiJson.map(value);
    return NotificationPacing(
      priority: NotificationPriority.fromJson(
        json['priority'] ?? fallbackPriority.wireName,
      ),
      safetyCritical: ApiJson.boolValue(
        json['safetyCritical'],
        fallbackSafetyCritical,
      ),
      deferPolicy: NotificationDeferPolicy.fromJson(json['deferPolicy']),
      quietHours: NotificationQuietHours.fromJson(json['quietHours']),
      deferred: ApiJson.boolValue(json['deferred']),
      deferUntil: ApiJson.optionalString(json['deferUntil']),
      overrideReason: NotificationSafetyOverrideReason.fromJson(
        json['overrideReason'],
      ),
    );
  }

  bool get hasSafetyOverride =>
      overrideReason == NotificationSafetyOverrideReason.safetyCritical;

  bool get hasHighPriorityOverride =>
      overrideReason == NotificationSafetyOverrideReason.highPriority;
}

class LifeNestNotification {
  final String id;
  final String userId;
  final String type;
  final String title;
  final String body;
  final List<String> channels;
  final NotificationPriority priority;
  final List<String> tags;
  final bool safetyCritical;
  final NotificationPacing pacing;
  final NotificationStatus status;
  final Map<String, Object?>? metadata;
  final String createdAt;
  final String? scheduledFor;
  final String? deliveredAt;
  final String? readAt;
  final String? failureReason;

  const LifeNestNotification({
    required this.id,
    required this.userId,
    required this.type,
    required this.title,
    required this.body,
    required this.channels,
    required this.priority,
    required this.tags,
    required this.safetyCritical,
    required this.pacing,
    required this.status,
    this.metadata,
    required this.createdAt,
    this.scheduledFor,
    this.deliveredAt,
    this.readAt,
    this.failureReason,
  });

  factory LifeNestNotification.fromJson(Object? value) {
    final json = ApiJson.map(value);
    final priority = NotificationPriority.fromJson(json['priority']);
    final safetyCritical = ApiJson.boolValue(json['safetyCritical']);

    return LifeNestNotification(
      id: ApiJson.stringValue(json['id']),
      userId: ApiJson.stringValue(json['userId']),
      type: ApiJson.stringValue(json['type'], 'support_thread_update'),
      title: ApiJson.stringValue(json['title'], 'LifeNest update'),
      body: ApiJson.stringValue(
        json['body'],
        'You have a new LifeNest update.',
      ),
      channels: ApiJson.stringList(json['channels']),
      priority: priority,
      tags: ApiJson.stringList(json['tags']),
      safetyCritical: safetyCritical,
      pacing: NotificationPacing.fromJson(
        json['pacing'],
        fallbackPriority: priority,
        fallbackSafetyCritical: safetyCritical,
      ),
      status: NotificationStatus.fromJson(json['status']),
      metadata: ApiJson.optionalMap(json['metadata']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      scheduledFor: ApiJson.optionalString(json['scheduledFor']),
      deliveredAt: ApiJson.optionalString(json['deliveredAt']),
      readAt: ApiJson.optionalString(json['readAt']),
      failureReason: ApiJson.optionalString(json['failureReason']),
    );
  }

  bool get isDeferred => pacing.deferred;

  bool get isSafetyCritical => safetyCritical || pacing.safetyCritical;

  bool get isUrgent =>
      isSafetyCritical ||
      priority == NotificationPriority.urgent ||
      pacing.priority == NotificationPriority.urgent;

  String? get deferUntil => pacing.deferUntil ?? scheduledFor;

  String? get creatorActionTag {
    for (final tag in tags) {
      if (tag.startsWith('creator_') && tag != 'creator_action') {
        return tag;
      }
    }

    return tags.contains('creator_action') ? 'creator_action' : null;
  }

  String? get creatorActionLabel {
    return switch (creatorActionTag) {
      'creator_like' => 'Creator like',
      'creator_save' => 'Creator save',
      'creator_tip' => 'Creator appreciation',
      'creator_boost' => 'Creator visibility support',
      'creator_report' => 'Creator report',
      'creator_comment' => 'Creator comment',
      'creator_follow' => 'Creator follow',
      'creator_replay' => 'Creator replay',
      'creator_action' => 'Creator action',
      _ => null,
    };
  }

  String? get routeTarget {
    final explicitRoute = _metadataString('route');
    if (explicitRoute != null && explicitRoute.isNotEmpty) {
      return explicitRoute;
    }

    return switch (type) {
      'support_thread_update' => _groupRoute ?? _roomRoute ?? '/notifications',
      'creator_action' => _creatorRoute,
      'replay_ready' => _replayRoute,
      'wallet_update' || 'wallet_payout' => '/wallet',
      'storefront_update' => _storefrontRoute,
      _ => null,
    };
  }

  String? get _roomRoute {
    final roomId = _metadataString('roomId');
    return roomId == null || roomId.isEmpty ? null : '/live/rooms/$roomId';
  }

  String? get _groupRoute {
    final groupId = _metadataString('groupId');
    return groupId == null || groupId.isEmpty ? null : '/support/groups/$groupId';
  }

  String? get _replayRoute {
    final replayId = _metadataString('replayId');
    return replayId == null || replayId.isEmpty ? null : '/replays/$replayId';
  }

  String? get _storefrontRoute {
    final storefrontId = _metadataString('storefrontId');
    if (storefrontId == null || storefrontId.isEmpty) {
      return null;
    }
    return '/storefronts/$storefrontId/catalog';
  }

  String? get _creatorRoute {
    final creatorId = _metadataString('creatorId') ?? 'creator_demo';
    return '/creators/$creatorId/preview';
  }

  String? _metadataString(String key) {
    final value = metadata?[key];
    if (value == null) {
      return null;
    }
    final trimmed = value.toString().trim();
    return trimmed.isEmpty ? null : trimmed;
  }
}
