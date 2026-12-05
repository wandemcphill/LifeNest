import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/storage/storage.dart';
import '../models/creator_upload_moderation.dart';

class CreatorUploadModerationRepository {
  const CreatorUploadModerationRepository(
    this._apiClient, {
    StorageRepository? storageRepository,
  }) : _storageRepository = storageRepository;

  final ApiClient _apiClient;
  final StorageRepository? _storageRepository;

  StorageRepository get _storageRepositoryOrDefault =>
      _storageRepository ?? StorageRepository(_apiClient);

  Future<List<CreatorUploadCaseSummary>> listCreatorUploadCases() async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.moderationCases,
    );
    final body = response.body;
    final records = body is List
        ? ApiJson.mapList(body)
        : ApiJson.mapList(
            ApiJson.map(body)['cases'] ?? ApiJson.map(body)['items'],
          );
    return records
        .where(
          (json) =>
              ApiJson.stringValue(json['source']) == 'creator_upload_metadata',
        )
        .map(CreatorUploadCaseSummary.fromJson)
        .where((item) => item.id.isNotEmpty)
        .toList(growable: false);
  }

  Future<CreatorUploadModerationSubmission> submitMetadata(
    CreatorUploadMetadataSubmissionRequest request,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.moderationCreatorUploadSubmissions,
      body: request.toJson(),
    );

    return CreatorUploadModerationSubmission.fromJson(response.body);
  }

  Future<StorageUploadResult> uploadNestReelVideo({
    required String creatorId,
    required StorageUploadFile file,
    String? submissionId,
    Map<String, Object?> metadata = const <String, Object?>{},
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) {
    return _storageRepositoryOrDefault.uploadFile(
      assetType: LifeNestStorageAssetType.nestReelVideo,
      ownerId: creatorId,
      file: file,
      visibility: LifeNestStorageVisibility.private,
      metadata: {
        'surface': 'nestreel_video',
        if (submissionId != null && submissionId.trim().isNotEmpty)
          'submissionId': submissionId.trim(),
        ...metadata,
      },
      cancelToken: cancelToken,
      onProgress: onProgress,
      requestDownloadUrl: true,
    );
  }

  Future<StorageUploadResult> uploadNestReelThumbnail({
    required String creatorId,
    required StorageUploadFile file,
    String? submissionId,
    Map<String, Object?> metadata = const <String, Object?>{},
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) {
    return _storageRepositoryOrDefault.uploadFile(
      assetType: LifeNestStorageAssetType.nestReelThumbnail,
      ownerId: creatorId,
      file: file,
      visibility: LifeNestStorageVisibility.private,
      metadata: {
        'surface': 'nestreel_thumbnail',
        if (submissionId != null && submissionId.trim().isNotEmpty)
          'submissionId': submissionId.trim(),
        ...metadata,
      },
      cancelToken: cancelToken,
      onProgress: onProgress,
      requestDownloadUrl: true,
    );
  }
}
