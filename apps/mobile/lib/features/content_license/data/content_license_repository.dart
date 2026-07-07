import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';

/// Creator→institution content licensing. The creator manages listings and
/// sees who has licensed their content; institutions browse/purchase from the
/// Console (apps/admin) — there is no purchase flow here.
class ContentLicenseRepository {
  ContentLicenseRepository(this._apiClient);

  final ApiClient _apiClient;

  /// The signed-in creator's listings.
  Future<List<LicenseListing>> myListings() async {
    final response = await _apiClient.get('/content-licenses/mine');
    return ApiJson.mapList(response.body)
        .map(LicenseListing.fromJson)
        .toList(growable: false);
  }

  /// Publish a listing. `rightsCleared: true` requires the creator already
  /// hold the `content_licensing` consent grant (POST /privacy/consent) — the
  /// server enforces this; a missing grant surfaces as a 403 here.
  Future<LicenseListing> createListing({
    required String assetId,
    required String title,
    required int priceNgn,
    required String usageScope,
    String? territory,
    required int termDays,
    String exclusivity = 'non_exclusive',
    bool rightsCleared = false,
  }) async {
    final response = await _apiClient.post(
      '/content-licenses',
      body: {
        'assetId': assetId,
        'title': title,
        'priceNgn': priceNgn,
        'usageScope': usageScope,
        if (territory != null) 'territory': territory,
        'termDays': termDays,
        'exclusivity': exclusivity,
        'rightsCleared': rightsCleared,
      },
    );
    return LicenseListing.fromJson(ApiJson.map(response.body));
  }

  Future<LicenseListing> updateListing(
    String listingId, {
    int? priceNgn,
    bool? rightsCleared,
    bool? active,
  }) async {
    final response = await _apiClient.patch(
      '/content-licenses/$listingId',
      body: {
        if (priceNgn != null) 'priceNgn': priceNgn,
        if (rightsCleared != null) 'rightsCleared': rightsCleared,
        if (active != null) 'active': active,
      },
    );
    return LicenseListing.fromJson(ApiJson.map(response.body));
  }

  /// Withdraw licensing for a single asset (takedown). Cancels every active
  /// agreement on it; flags a refund if money had already settled.
  Future<List<LicenseAgreement>> revokeAsset(String assetId, {String? reason}) async {
    final response = await _apiClient.post(
      '/content-licenses/assets/$assetId/revoke',
      body: {if (reason != null) 'reason': reason},
    );
    final body = ApiJson.map(response.body);
    return ApiJson.mapList(body['revokedAgreements'])
        .map(LicenseAgreement.fromJson)
        .toList(growable: false);
  }

  /// Sales: every institution that has licensed the creator's content.
  Future<List<LicenseAgreement>> myAgreements() async {
    final response = await _apiClient.get('/content-licenses/mine/agreements');
    return ApiJson.mapList(response.body)
        .map(LicenseAgreement.fromJson)
        .toList(growable: false);
  }
}

class LicenseListing {
  final String id;
  final String assetId;
  final String title;
  final int priceNgn;
  final String usageScope;
  final String territory;
  final int termDays;
  final String exclusivity;
  final bool rightsCleared;
  final bool active;

  const LicenseListing({
    required this.id,
    required this.assetId,
    required this.title,
    required this.priceNgn,
    required this.usageScope,
    required this.territory,
    required this.termDays,
    required this.exclusivity,
    required this.rightsCleared,
    required this.active,
  });

  factory LicenseListing.fromJson(Map<String, Object?> json) {
    return LicenseListing(
      id: ApiJson.stringValue(json['id']),
      assetId: ApiJson.stringValue(json['assetId']),
      title: ApiJson.stringValue(json['title']),
      priceNgn: ApiJson.intValue(json['priceNgn']),
      usageScope: ApiJson.stringValue(json['usageScope'], 'educational'),
      territory: ApiJson.stringValue(json['territory'], 'worldwide'),
      termDays: ApiJson.intValue(json['termDays'], 365),
      exclusivity: ApiJson.stringValue(json['exclusivity'], 'non_exclusive'),
      rightsCleared: ApiJson.boolValue(json['rightsCleared']),
      active: ApiJson.boolValue(json['active']),
    );
  }
}

class LicenseGrantedRights {
  final String usageScope;
  final String territory;
  final int termDays;
  final String exclusivity;

  const LicenseGrantedRights({
    required this.usageScope,
    required this.territory,
    required this.termDays,
    required this.exclusivity,
  });

  factory LicenseGrantedRights.fromJson(Map<String, Object?> json) {
    return LicenseGrantedRights(
      usageScope: ApiJson.stringValue(json['usageScope'], 'educational'),
      territory: ApiJson.stringValue(json['territory'], 'worldwide'),
      termDays: ApiJson.intValue(json['termDays'], 365),
      exclusivity: ApiJson.stringValue(json['exclusivity'], 'non_exclusive'),
    );
  }
}

class LicenseAgreement {
  final String id;
  final String listingId;
  final String assetId;
  final String licenseeOrgId;
  final int amountNgn;
  final String status; // requested | confirmed | paid | granted | cancelled
  final LicenseGrantedRights grantedRights;
  final String expiresAt;
  final bool refundRequired;

  const LicenseAgreement({
    required this.id,
    required this.listingId,
    required this.assetId,
    required this.licenseeOrgId,
    required this.amountNgn,
    required this.status,
    required this.grantedRights,
    required this.expiresAt,
    required this.refundRequired,
  });

  factory LicenseAgreement.fromJson(Map<String, Object?> json) {
    return LicenseAgreement(
      id: ApiJson.stringValue(json['id']),
      listingId: ApiJson.stringValue(json['listingId']),
      assetId: ApiJson.stringValue(json['assetId']),
      licenseeOrgId: ApiJson.stringValue(json['licenseeOrgId']),
      amountNgn: ApiJson.intValue(json['amountNgn']),
      status: ApiJson.stringValue(json['status'], 'requested'),
      grantedRights: LicenseGrantedRights.fromJson(ApiJson.map(json['grantedRights'])),
      expiresAt: ApiJson.stringValue(json['expiresAt']),
      refundRequired: ApiJson.boolValue(json['refundRequired']),
    );
  }
}
