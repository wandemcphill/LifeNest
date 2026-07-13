import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class HospitalFacilityRepository {
  final ApiClient _apiClient;

  const HospitalFacilityRepository(this._apiClient);

  Future<List<HospitalFacility>> listFacilities() async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.hospitalFacilities,
    );

    return ApiJson.mapList(
      response.body,
    ).map(HospitalFacility.fromJson).toList(growable: false);
  }

  Future<HospitalFacility> getFacility(String id) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.hospitalFacility(id),
    );

    return HospitalFacility.fromJson(ApiJson.map(response.body));
  }
}

class HospitalFacility {
  final String id;
  final String name;
  final String? address;
  final List<String> services;
  final String verificationStatus;
  final String createdAt;
  final String updatedAt;

  const HospitalFacility({
    required this.id,
    required this.name,
    required this.services,
    required this.verificationStatus,
    required this.createdAt,
    required this.updatedAt,
    this.address,
  });

  factory HospitalFacility.fromJson(Map<String, Object?> json) {
    return HospitalFacility(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      address: json['address'] == null
          ? null
          : ApiJson.stringValue(json['address']),
      services: ApiJson.stringList(json['services']),
      verificationStatus: ApiJson.stringValue(
        json['verificationStatus'],
        'approved',
      ),
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
    );
  }
}
