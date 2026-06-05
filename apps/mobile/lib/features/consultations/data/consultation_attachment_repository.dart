import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/storage/storage.dart';

class ConsultationAttachmentUploadResult {
  const ConsultationAttachmentUploadResult({
    required this.upload,
    required this.attachment,
  });

  final StorageUploadResult upload;
  final Map<String, Object?> attachment;
}

class ConsultationAttachmentRepository {
  ConsultationAttachmentRepository(
    this._apiClient, {
    StorageRepository? storageRepository,
  }) : _storageRepository = storageRepository ?? StorageRepository(_apiClient);

  final ApiClient _apiClient;
  final StorageRepository _storageRepository;

  Future<ConsultationAttachmentUploadResult> uploadAttachment({
    required String consultationId,
    required String ownerId,
    required StorageUploadFile file,
    String attachmentKind = 'document',
    String? idempotencyKey,
    Map<String, Object?> metadata = const <String, Object?>{},
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) async {
    final upload = await _storageRepository.uploadFile(
      assetType: LifeNestStorageAssetType.consultationAttachment,
      ownerId: ownerId,
      file: file,
      visibility: LifeNestStorageVisibility.private,
      metadata: {
        'surface': 'consultation_attachment',
        'consultationId': consultationId,
        'attachmentKind': attachmentKind,
        ...metadata,
      },
      cancelToken: cancelToken,
      onProgress: onProgress,
      requestDownloadUrl: true,
    );

    final response = await _apiClient.post(
      '${LifeNestApiEndpoints.consultation(consultationId)}/attachments',
      body: {
        'attachmentKind': attachmentKind,
        'objectKey': upload.asset.objectKey,
        'sha256': upload.asset.sha256,
        'checksum': upload.asset.sha256,
        'contentHash': upload.asset.sha256,
        'mimeType': upload.asset.mimeType,
        'filename': upload.asset.filename,
        'sizeBytes': upload.asset.sizeBytes,
        'metadata': {
          'storageAssetId': upload.asset.id,
          'bucket': upload.asset.bucket,
          ...metadata,
        },
        'signedUrlIssuedAt': upload.asset.updatedAt,
        if (idempotencyKey != null && idempotencyKey.trim().isNotEmpty)
          'idempotencyKey': idempotencyKey.trim(),
      },
    );

    return ConsultationAttachmentUploadResult(
      upload: upload,
      attachment: ApiJson.map(response.body),
    );
  }
}
