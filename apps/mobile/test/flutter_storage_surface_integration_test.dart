import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/core/storage/storage.dart';
import 'package:lifenest_mobile/features/chat/data/chat_attachment_repository.dart';
import 'package:lifenest_mobile/features/consultations/data/consultation_attachment_repository.dart';
import 'package:lifenest_mobile/features/creator_studio/data/creator_upload_moderation_repository.dart';
import 'package:lifenest_mobile/features/live/data/replay_repository.dart';
import 'package:lifenest_mobile/features/medical/data/provider_marketplace_repository.dart';
import 'package:lifenest_mobile/features/profile/data/profile_storage_repository.dart';

void main() {
  test('profile photos upload and persist avatar URL', () async {
    final apiClient = _SurfaceApiClient();
    final storage = StorageRepository(
      apiClient,
      objectUploader: _SurfaceUploader(),
    );
    final repository = ProfileStorageRepository(
      apiClient,
      storageRepository: storage,
    );

    final result = await repository.uploadProfilePhoto(
      userId: 'user-1',
      file: _file('avatar.png', 'image/png'),
    );

    expect(apiClient.uploadAssetTypes, ['avatar']);
    expect(apiClient.patchPaths, [LifeNestApiEndpoints.user('user-1')]);
    expect(apiClient.lastPatchBody?['avatarUrl'], result.avatarUrl);
  });

  test('doctor credentials use credential_document storage asset', () async {
    final apiClient = _SurfaceApiClient();
    final repository = HealthcareProviderMarketplaceRepository(
      apiClient,
      storageRepository: StorageRepository(
        apiClient,
        objectUploader: _SurfaceUploader(),
      ),
    );

    await repository.uploadCredentialDocument(
      ownerId: 'provider-1',
      subjectId: 'professional-1',
      credentialType: 'professional_license',
      file: _file('license.pdf', 'application/pdf'),
    );

    expect(apiClient.uploadAssetTypes, ['credential_document']);
    expect(
      apiClient.completeBodies.single['metadata'],
      containsPair('credentialType', 'professional_license'),
    );
  });

  test(
    'consultation attachments complete storage before clinical metadata write',
    () async {
      final apiClient = _SurfaceApiClient();
      final repository = ConsultationAttachmentRepository(
        apiClient,
        storageRepository: StorageRepository(
          apiClient,
          objectUploader: _SurfaceUploader(),
        ),
      );

      final result = await repository.uploadAttachment(
        consultationId: 'consultation-1',
        ownerId: 'patient-1',
        file: _file('result.pdf', 'application/pdf'),
        idempotencyKey: 'attachment-once',
      );

      expect(apiClient.uploadAssetTypes, ['consultation_attachment']);
      expect(
        apiClient.postPaths,
        contains(
          '${LifeNestApiEndpoints.consultation('consultation-1')}/attachments',
        ),
      );
      expect(result.attachment['objectKey'], result.upload.asset.objectKey);
    },
  );

  test(
    'chat attachments persist StorageAsset and obtain download URL',
    () async {
      final apiClient = _SurfaceApiClient();
      final repository = ChatAttachmentRepository(
        apiClient,
        storageRepository: StorageRepository(
          apiClient,
          objectUploader: _SurfaceUploader(),
        ),
      );

      final result = await repository.uploadAttachment(
        ownerId: 'user-1',
        conversationId: 'support-thread-1',
        file: _file('note.pdf', 'application/pdf'),
      );

      expect(apiClient.uploadAssetTypes, ['chat_attachment']);
      expect(
        result.download?.download.url,
        'https://storage.lifenest.test/download',
      );
    },
  );

  test(
    'NestReel videos and thumbnails upload as private storage assets',
    () async {
      final apiClient = _SurfaceApiClient();
      final repository = CreatorUploadModerationRepository(
        apiClient,
        storageRepository: StorageRepository(
          apiClient,
          objectUploader: _SurfaceUploader(),
        ),
      );

      await repository.uploadNestReelVideo(
        creatorId: 'creator-1',
        submissionId: 'submission-1',
        file: _file('reel.mp4', 'video/mp4'),
      );
      await repository.uploadNestReelThumbnail(
        creatorId: 'creator-1',
        submissionId: 'submission-1',
        file: _file('thumbnail.png', 'image/png'),
      );

      expect(apiClient.uploadAssetTypes, [
        'nestreel_video',
        'nestreel_thumbnail',
      ]);
    },
  );

  test('room recordings use room_recording storage asset', () async {
    final apiClient = _SurfaceApiClient();
    final repository = ReplayRepository(
      apiClient,
      storageRepository: StorageRepository(
        apiClient,
        objectUploader: _SurfaceUploader(),
      ),
    );

    await repository.uploadRoomRecording(
      ownerId: 'provider-1',
      roomId: 'room-1',
      recordingId: 'recording-1',
      file: _file('recording.mp4', 'video/mp4'),
    );

    expect(apiClient.uploadAssetTypes, ['room_recording']);
  });
}

StorageUploadFile _file(String filename, String mimeType) {
  return StorageUploadFile(
    bytes: Uint8List.fromList('$filename body'.codeUnits),
    filename: filename,
    mimeType: mimeType,
  );
}

class _SurfaceApiClient extends ApiClient {
  _SurfaceApiClient() : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final postPaths = <String>[];
  final patchPaths = <String>[];
  final uploadAssetTypes = <String>[];
  final completeBodies = <Map<String, Object?>>[];
  Map<String, Object?>? lastPatchBody;

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    postPaths.add(path);
    final mapped = body is Map<String, Object?>
        ? body
        : Map<String, Object?>.from(body as Map);

    if (path == LifeNestApiEndpoints.storageUploadUrl) {
      uploadAssetTypes.add(mapped['assetType']?.toString() ?? '');
      return _response(path, _uploadUrlResponse(mapped));
    }
    if (path == LifeNestApiEndpoints.storageComplete) {
      completeBodies.add(mapped);
      return _response(path, {
        'asset': {
          ..._assetFromComplete(mapped),
          'status': 'uploaded',
          'completedAt': '2026-06-04T12:01:00.000Z',
        },
        'providerInterface': {'provider': 'local', 'status': 'configured'},
      });
    }
    if (path.endsWith('/attachments')) {
      return _response(path, {'id': 'clinical-attachment-1', ...mapped});
    }

    return _response(path, const <String, Object?>{});
  }

  @override
  Future<ApiResponse> patch(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    patchPaths.add(path);
    lastPatchBody = body is Map<String, Object?>
        ? body
        : Map<String, Object?>.from(body as Map);
    return _response(path, {
      'id': path.split('/').last,
      'displayName': 'LifeNest Member',
      'avatarUrl': lastPatchBody?['avatarUrl'],
    });
  }

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    return _response(path, {
      'asset': _asset(),
      'download': {
        'provider': 'local',
        'operation': 'download',
        'bucket': 'lifenest-private',
        'objectKey': 'media/private/object',
        'visibility': 'private',
        'expiresInSeconds': 900,
        'method': 'GET',
        'url': 'https://storage.lifenest.test/download',
        'status': 'configured',
        'requiredHeaders': const <String, Object?>{},
      },
      'providerInterface': {'provider': 'local', 'status': 'configured'},
    });
  }

  ApiResponse _response(String path, Object? body) {
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const <String, List<String>>{},
      body: body,
      rawBody: '',
    );
  }

  Map<String, Object?> _uploadUrlResponse(Map<String, Object?> body) {
    final asset = _assetFromRequest(body);
    return {
      'asset': asset,
      'upload': {
        'provider': 'local',
        'operation': 'upload',
        'bucket': asset['bucket'],
        'objectKey': asset['objectKey'],
        'visibility': asset['visibility'],
        'expiresInSeconds': 900,
        'method': 'PUT',
        'url': 'https://storage.lifenest.test/upload',
        'status': 'configured',
        'requiredHeaders': {
          'content-type': body['mimeType'],
          'x-amz-checksum-sha256': body['sha256'],
        },
      },
      'policy': {'provider': 'local'},
      'providerInterface': {'provider': 'local', 'status': 'configured'},
    };
  }

  Map<String, Object?> _assetFromRequest(Map<String, Object?> body) {
    final assetType = body['assetType']?.toString() ?? 'asset';
    final ownerId = body['ownerId']?.toString() ?? 'owner';
    return {
      'id': 'asset-$assetType-${uploadAssetTypes.length}',
      'assetType': assetType,
      'ownerId': ownerId,
      'provider': 'local',
      'bucket': 'lifenest-private',
      'objectKey': 'media/private/$assetType/$ownerId/${body['sha256']}',
      'visibility': body['visibility'] ?? 'private',
      'sha256': body['sha256'],
      'mimeType': body['mimeType'],
      'sizeBytes': body['sizeBytes'],
      'filename': body['filename'],
      'status': 'upload_url_issued',
      'scanStatus': 'required',
      'moderationStatus': 'pending',
      'metadata': body['metadata'],
      'createdAt': '2026-06-04T12:00:00.000Z',
      'updatedAt': '2026-06-04T12:00:00.000Z',
    };
  }

  Map<String, Object?> _assetFromComplete(Map<String, Object?> body) {
    return {
      ..._asset(),
      'id': body['assetId'],
      'ownerId': body['ownerId'],
      'bucket': body['bucket'],
      'objectKey': body['objectKey'],
      'sha256': body['sha256'],
      'mimeType': body['mimeType'],
      'sizeBytes': body['sizeBytes'],
      'filename': body['filename'],
      'metadata': body['metadata'],
    };
  }

  Map<String, Object?> _asset() {
    return {
      'id': 'asset',
      'assetType': 'avatar',
      'ownerId': 'owner',
      'provider': 'local',
      'bucket': 'lifenest-private',
      'objectKey': 'media/private/object',
      'visibility': 'private',
      'sha256': 'hash',
      'mimeType': 'image/png',
      'sizeBytes': 12,
      'filename': 'asset.png',
      'status': 'uploaded',
      'scanStatus': 'required',
      'moderationStatus': 'pending',
      'createdAt': '2026-06-04T12:00:00.000Z',
      'updatedAt': '2026-06-04T12:01:00.000Z',
    };
  }
}

class _SurfaceUploader implements StorageObjectUploader {
  @override
  Future<StorageObjectUploadResponse> upload(
    StorageSignedUrl upload,
    Uint8List bytes, {
    Duration timeout = const Duration(seconds: 45),
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) async {
    cancelToken?.throwIfCancelled();
    onProgress?.call(
      StorageUploadProgress(bytesSent: 0, totalBytes: bytes.length),
    );
    onProgress?.call(
      StorageUploadProgress(bytesSent: bytes.length, totalBytes: bytes.length),
    );
    return const StorageObjectUploadResponse(statusCode: 200);
  }
}
