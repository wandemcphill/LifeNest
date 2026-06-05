import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/storage/storage.dart';

class ProfilePhotoUploadResult {
  const ProfilePhotoUploadResult({required this.upload, required this.profile});

  final StorageUploadResult upload;
  final Map<String, Object?> profile;

  String? get avatarUrl => ApiJson.optionalString(profile['avatarUrl']);
}

class ProfileStorageRepository {
  ProfileStorageRepository(
    this._apiClient, {
    StorageRepository? storageRepository,
  }) : _storageRepository = storageRepository ?? StorageRepository(_apiClient);

  final ApiClient _apiClient;
  final StorageRepository _storageRepository;

  Future<ProfilePhotoUploadResult> uploadProfilePhoto({
    required String userId,
    required StorageUploadFile file,
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) async {
    final upload = await _storageRepository.uploadFile(
      assetType: LifeNestStorageAssetType.avatar,
      ownerId: userId,
      file: file,
      visibility: LifeNestStorageVisibility.public,
      metadata: const {'surface': 'profile_photo'},
      cancelToken: cancelToken,
      onProgress: onProgress,
      requestDownloadUrl: true,
    );
    final avatarUrl = upload.download?.download.url;
    if (avatarUrl == null || avatarUrl.trim().isEmpty) {
      throw const StorageUploadException(
        'Avatar upload completed without a download URL.',
      );
    }

    final response = await _apiClient.patch(
      LifeNestApiEndpoints.user(userId),
      body: {'avatarUrl': avatarUrl, 'avatarAssetId': upload.asset.id},
    );

    return ProfilePhotoUploadResult(
      upload: upload,
      profile: ApiJson.map(response.body),
    );
  }
}
