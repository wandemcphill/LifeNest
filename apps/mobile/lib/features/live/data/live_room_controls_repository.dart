import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class BoostCurrencies {
  static const ngn = 'NGN';
  static const coins = 'COINS';

  const BoostCurrencies._();
}

class BoostSurfaces {
  static const livestream = 'LIVESTREAM';
  static const room = 'ROOM';
  static const replay = 'REPLAY';

  const BoostSurfaces._();
}

/// Data layer for live-room monetization + moderation: boosts, coin tips, NGN
/// appreciation, raise-hand / stage queue, role transitions, audience mode,
/// private conversations, and moderation actions.
class LiveRoomControlsRepository {
  const LiveRoomControlsRepository(this._apiClient);

  final ApiClient _apiClient;

  // ── Monetization ──────────────────────────────────────────────────────────

  Future<BoostSendResult> sendBoost({
    required String recipientId,
    required String roomId,
    required num amount,
    String currency = BoostCurrencies.coins,
    String surface = BoostSurfaces.livestream,
    String? boostType,
    String? reference,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.livestreamBoosts,
      body: {
        'recipientId': recipientId,
        'roomId': roomId,
        'amount': amount,
        'currency': currency,
        'surface': surface,
        if (boostType != null) 'boostType': boostType,
        if (reference != null) 'reference': reference,
      },
    );
    return BoostSendResult.fromJson(ApiJson.map(response.body));
  }

  Future<void> sendCoinTip({
    required String recipientId,
    required int coins,
    String targetType = BoostSurfaces.livestream,
    String? contentId,
    String? idempotencyKey,
  }) async {
    await _apiClient.post(
      LifeNestApiEndpoints.coinTips,
      body: {
        'recipientId': recipientId,
        'coins': coins,
        'targetType': targetType,
        if (contentId != null) 'contentId': contentId,
        if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
      },
    );
  }

  // ── Stage management ────────────────────────────────────────────────────────

  Future<void> raiseHand(String roomId, {String requestType = 'audio'}) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomStageRaiseHand(roomId),
      body: {'requestType': requestType},
    );
  }

  Future<List<StageRequest>> stageQueue(String roomId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.roomStageQueue(roomId),
    );
    return ApiJson.mapList(
      response.body,
    ).map(StageRequest.fromJson).toList(growable: false);
  }

  Future<void> approveStageRequest(String roomId, String requestId) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomStageApprove(roomId, requestId),
    );
  }

  Future<void> declineStageRequest(String roomId, String requestId) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomStageDecline(roomId, requestId),
    );
  }

  Future<void> promote(String roomId, String userId, {String? role}) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomStagePromote(roomId),
      body: {'userId': userId, if (role != null) 'role': role},
    );
  }

  Future<void> demote(String roomId, String userId) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomStageDemote(roomId),
      body: {'userId': userId},
    );
  }

  Future<void> setAudienceOnly(
    String roomId,
    String userId, {
    bool audienceOnly = true,
  }) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomStageAudienceOnly(roomId),
      body: {'userId': userId, 'audienceOnly': audienceOnly},
    );
  }

  Future<void> startPrivateConversation(
    String roomId,
    String participantId, {
    List<String> otherParticipantIds = const [],
  }) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomStagePrivateConversationStart(roomId),
      body: {
        'participantId': participantId,
        'otherParticipantIds': otherParticipantIds,
      },
    );
  }

  Future<void> endPrivateConversation(
    String roomId, {
    List<String> restoreParticipantIds = const [],
  }) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomStagePrivateConversationEnd(roomId),
      body: {'restoreParticipantIds': restoreParticipantIds},
    );
  }

  // ── Moderation ──────────────────────────────────────────────────────────────

  Future<void> moderate(
    String roomId,
    String action, {
    required String targetUserId,
    String? reason,
  }) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomModerationAction(roomId, action),
      body: {
        'targetUserId': targetUserId,
        if (reason != null) 'reason': reason,
      },
    );
  }
}

class BoostSendResult {
  const BoostSendResult({
    required this.reference,
    required this.surface,
    required this.currency,
    required this.amount,
    required this.creatorShare,
    required this.platformShare,
  });

  final String reference;
  final String surface;
  final String currency;
  final double amount;
  final double creatorShare;
  final double platformShare;

  factory BoostSendResult.fromJson(Map<String, Object?> json) {
    return BoostSendResult(
      reference: ApiJson.stringValue(json['reference']),
      surface: ApiJson.stringValue(json['surface'], BoostSurfaces.livestream),
      currency: ApiJson.stringValue(json['currency'], BoostCurrencies.coins),
      amount: ApiJson.doubleValue(json['amount']),
      creatorShare: ApiJson.doubleValue(json['creatorShare']),
      platformShare: ApiJson.doubleValue(json['platformShare']),
    );
  }
}

class StageRequest {
  const StageRequest({
    required this.id,
    required this.userId,
    required this.requestType,
    required this.status,
  });

  final String id;
  final String userId;
  final String requestType;
  final String status;

  factory StageRequest.fromJson(Map<String, Object?> json) {
    return StageRequest(
      id: ApiJson.stringValue(json['id']),
      userId: ApiJson.stringValue(json['userId']),
      requestType: ApiJson.stringValue(json['requestType'], 'audio'),
      status: ApiJson.stringValue(json['status'], 'requested'),
    );
  }
}
