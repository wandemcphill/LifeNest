import '../../../core/network/api_client.dart';
import '../../../core/storage/storage.dart';

/// Quarantined. Nest direct messages do not accept attachments.
///
/// Storage can still upload a private `chat_attachment` asset, but there is
/// no message-attachment send path on `/messages`. Leave this unused by the
/// inbox and thread screens.
class ChatAttachmentRepository {
  ChatAttachmentRepository(
    ApiClient apiClient, {
    StorageRepository? storageRepository,
  }) : _storageRepository = storageRepository ?? StorageRepository(apiClient);

  final StorageRepository _storageRepository;

  Future<StorageUploadResult> uploadAttachment({
    required String ownerId,
    required StorageUploadFile file,
    String? conversationId,
    Map<String, Object?> metadata = const <String, Object?>{},
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) {
    return _storageRepository.uploadFile(
      assetType: LifeNestStorageAssetType.chatAttachment,
      ownerId: ownerId,
      file: file,
      visibility: LifeNestStorageVisibility.private,
      metadata: {
        'surface': 'chat_attachment',
        if (conversationId != null && conversationId.trim().isNotEmpty)
          'conversationId': conversationId.trim(),
        ...metadata,
      },
      cancelToken: cancelToken,
      onProgress: onProgress,
      requestDownloadUrl: true,
    );
  }
}
