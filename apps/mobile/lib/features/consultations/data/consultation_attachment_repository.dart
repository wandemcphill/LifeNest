import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/network/security_pin_header.dart';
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

  Future<List<ConsultationAttachmentSummary>> listAttachments(
    String consultationId,
  ) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.consultationAttachments(consultationId),
    );
    final body = response.body;
    final records = body is List
        ? ApiJson.mapList(body)
        : ApiJson.mapList(
            ApiJson.map(body)['items'] ?? ApiJson.map(body)['attachments'],
          );
    if (records.isEmpty && body is Map && ApiJson.map(body)['id'] != null) {
      return <ConsultationAttachmentSummary>[
        ConsultationAttachmentSummary.fromJson(ApiJson.map(body)),
      ];
    }
    return records
        .map(ConsultationAttachmentSummary.fromJson)
        .where((item) => item.id.isNotEmpty || item.filename.isNotEmpty)
        .toList(growable: false);
  }

  Future<ConsultationAttachmentUploadResult> uploadAttachment({
    required String consultationId,
    required String ownerId,
    required StorageUploadFile file,
    String attachmentKind = 'document',
    String? idempotencyKey,
    String? pin,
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
      headers: securityPinHeaders(pin),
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

class ConsultationAttachmentSummary {
  const ConsultationAttachmentSummary({
    required this.id,
    required this.filename,
    required this.attachmentKind,
  });

  final String id;
  final String filename;
  final String attachmentKind;

  factory ConsultationAttachmentSummary.fromJson(Map<String, Object?> json) {
    return ConsultationAttachmentSummary(
      id: ApiJson.stringValue(json['id']).trim(),
      filename: ApiJson.stringValue(json['filename']).trim(),
      attachmentKind: ApiJson.stringValue(json['attachmentKind']).trim(),
    );
  }
}
