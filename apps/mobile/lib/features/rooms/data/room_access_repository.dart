import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class RoomAccessTypes {
  static const free = 'FREE';
  static const subscription = 'SUBSCRIPTION';
  static const oneTime = 'ONE_TIME';
  static const inviteOnly = 'INVITE_ONLY';

  const RoomAccessTypes._();
}

class RoomAccessRepository {
  const RoomAccessRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<List<String>> accessTypes(String roomId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.roomAccessTypesEndpoint(roomId),
    );
    final json = ApiJson.map(response.body);
    return ApiJson.stringList(json['accessTypes']);
  }

  /// Record a one-time access grant for the current user after payment.
  Future<RoomAccessGrantResult> purchaseAccess(
    String roomId, {
    String? reference,
    num? amountNgn,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomAccessPurchaseEndpoint(roomId),
      body: {
        if (reference != null) 'reference': reference,
        if (amountNgn != null) 'amountNgn': amountNgn,
      },
    );
    return RoomAccessGrantResult.fromJson(ApiJson.map(response.body));
  }
}

class RoomAccessGrantResult {
  const RoomAccessGrantResult({
    required this.roomId,
    required this.granted,
  });

  final String roomId;
  final String granted;

  factory RoomAccessGrantResult.fromJson(Map<String, Object?> json) {
    return RoomAccessGrantResult(
      roomId: ApiJson.stringValue(json['roomId']),
      granted: ApiJson.stringValue(json['granted']),
    );
  }
}
