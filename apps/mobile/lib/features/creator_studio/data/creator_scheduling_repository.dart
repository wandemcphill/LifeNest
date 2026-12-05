import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class CreatorSchedulingRepository {
  const CreatorSchedulingRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<CreatorHostReadiness> canHost(String creatorId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.creatorEconomyCanHost(creatorId),
    );
    return CreatorHostReadiness.fromJson(ApiJson.map(response.body));
  }

  Future<CreatorEconomySnapshot> metrics({String? creatorId}) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.creatorEconomyMetrics,
      queryParameters: {
        if (creatorId != null && creatorId.trim().isNotEmpty)
          'creatorId': creatorId.trim(),
      },
    );
    return CreatorEconomySnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<CreatorRoomRental> recordRoomRental({
    required String creatorId,
    required num amount,
    String currency = 'NGN',
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.creatorEconomyRoomRentals,
      body: {
        'creatorId': creatorId,
        'amount': amount,
        'currency': currency,
        'type': 'room_rental',
      },
    );
    return CreatorRoomRental.fromJson(ApiJson.map(response.body));
  }
}

class CreatorHostReadiness {
  const CreatorHostReadiness({
    required this.present,
    required this.creatorId,
    required this.canHost,
    required this.activeRoomRentals,
    required this.rule,
  });

  final bool present;
  final String creatorId;
  final bool? canHost;
  final int? activeRoomRentals;
  final String rule;

  factory CreatorHostReadiness.fromJson(Map<String, Object?> json) {
    final present =
        json.containsKey('canHost') ||
        json.containsKey('creatorId') ||
        json.containsKey('activeRoomRentals');
    return CreatorHostReadiness(
      present: present,
      creatorId: ApiJson.stringValue(json['creatorId']).trim(),
      canHost: json.containsKey('canHost')
          ? ApiJson.boolValue(json['canHost'])
          : null,
      activeRoomRentals: json.containsKey('activeRoomRentals')
          ? ApiJson.intValue(json['activeRoomRentals'])
          : null,
      rule: ApiJson.stringValue(json['rule']).trim(),
    );
  }
}

class CreatorEconomySnapshot {
  const CreatorEconomySnapshot({
    required this.present,
    required this.creatorId,
    required this.roomRentalCount,
    required this.rentals,
  });

  final bool present;
  final String creatorId;
  final int? roomRentalCount;
  final List<CreatorRoomRental> rentals;

  factory CreatorEconomySnapshot.fromJson(Map<String, Object?> json) {
    final events = ApiJson.mapList(json['events']);
    final rentals = <CreatorRoomRental>[
      for (final event in events)
        if (ApiJson.stringValue(event['type']) == 'room_rental')
          CreatorRoomRental.fromJson(event),
    ];
    return CreatorEconomySnapshot(
      present: json.isNotEmpty,
      creatorId: ApiJson.stringValue(json['creatorId']).trim(),
      roomRentalCount: json.containsKey('roomRentals')
          ? ApiJson.intValue(json['roomRentals'])
          : null,
      rentals: List<CreatorRoomRental>.unmodifiable(rentals),
    );
  }
}

class CreatorRoomRental {
  const CreatorRoomRental({
    required this.id,
    required this.creatorId,
    required this.amount,
    required this.currency,
    required this.createdAt,
  });

  final String id;
  final String creatorId;
  final num? amount;
  final String currency;
  final String createdAt;

  factory CreatorRoomRental.fromJson(Map<String, Object?> json) {
    final amount = json['amount'];
    return CreatorRoomRental(
      id: ApiJson.stringValue(json['id']).trim(),
      creatorId: ApiJson.stringValue(json['creatorId']).trim(),
      amount: amount is num ? amount : null,
      currency: ApiJson.stringValue(json['currency']).trim(),
      createdAt: ApiJson.stringValue(json['createdAt']).trim(),
    );
  }
}
