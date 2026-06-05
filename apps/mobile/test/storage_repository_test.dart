import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/core/storage/storage.dart';

void main() {
  test(
    'runs upload-url, object PUT, complete-upload, and download-url',
    () async {
      final apiClient = _FakeStorageApiClient();
      final uploader = _FakeObjectUploader();
      final repository = StorageRepository(apiClient, objectUploader: uploader);
      final progressEvents = <StorageUploadProgress>[];

      final result = await repository.uploadBytes(
        assetType: LifeNestStorageAssetType.avatar,
        ownerId: 'user-1',
        bytes: Uint8List.fromList('hello storage'.codeUnits),
        filename: 'avatar.png',
        mimeType: 'image/png',
        visibility: LifeNestStorageVisibility.public,
        metadata: const {'surface': 'profile_photo'},
        onProgress: progressEvents.add,
      );

      expect(apiClient.postPaths, [
        LifeNestApiEndpoints.storageUploadUrl,
        LifeNestApiEndpoints.storageComplete,
      ]);
      expect(apiClient.getPaths, [LifeNestApiEndpoints.storageDownloadUrl]);
      expect(apiClient.lastUploadUrlBody?['assetType'], 'avatar');
      expect(apiClient.lastUploadUrlBody?['ownerId'], 'user-1');
      expect(apiClient.lastUploadUrlBody?['mimeType'], 'image/png');
      expect(apiClient.lastCompleteBody?['assetId'], result.issued.asset.id);
      expect(
        apiClient.lastCompleteBody?['objectKey'],
        result.issued.asset.objectKey,
      );
      expect(apiClient.lastCompleteBody?['sha256'], result.asset.sha256);
      expect(uploader.urls.single, 'https://storage.lifenest.test/upload');
      expect(uploader.headers.single['content-type'], 'image/png');
      expect(
        uploader.headers.single['x-amz-checksum-sha256'],
        apiClient.lastUploadUrlBody?['sha256'],
      );
      expect(
        uploader.uploadedBytes.single,
        Uint8List.fromList('hello storage'.codeUnits),
      );
      expect(progressEvents.first.bytesSent, 0);
      expect(progressEvents.last.fraction, 1);
      expect(result.asset.status, 'uploaded');
      expect(
        result.download?.download.url,
        'https://storage.lifenest.test/download',
      );
    },
  );

  test('maps expired signed URL failures calmly', () async {
    final repository = StorageRepository(
      _FakeStorageApiClient(),
      objectUploader: _FakeObjectUploader(statusCode: HttpStatus.forbidden),
    );

    await expectLater(
      repository.uploadBytes(
        assetType: LifeNestStorageAssetType.chatAttachment,
        ownerId: 'user-1',
        bytes: Uint8List.fromList([1, 2, 3]),
        filename: 'note.pdf',
        mimeType: 'application/pdf',
      ),
      throwsA(isA<StorageUploadUrlExpiredException>()),
    );
  });

  test(
    'stops before complete-upload when cancelled during object upload',
    () async {
      final apiClient = _FakeStorageApiClient();
      final cancelToken = StorageUploadCancelToken();
      final repository = StorageRepository(
        apiClient,
        objectUploader: _FakeObjectUploader(cancelDuringUpload: true),
      );

      await expectLater(
        repository.uploadBytes(
          assetType: LifeNestStorageAssetType.consultationAttachment,
          ownerId: 'patient-1',
          bytes: Uint8List.fromList([1, 2, 3, 4]),
          filename: 'result.pdf',
          mimeType: 'application/pdf',
          cancelToken: cancelToken,
        ),
        throwsA(isA<StorageUploadCancelledException>()),
      );

      expect(apiClient.postPaths, [LifeNestApiEndpoints.storageUploadUrl]);
    },
  );

  test('maps object upload timeout', () async {
    final repository = StorageRepository(
      _FakeStorageApiClient(),
      objectUploader: _FakeObjectUploader(error: TimeoutException('slow PUT')),
    );

    await expectLater(
      repository.uploadBytes(
        assetType: LifeNestStorageAssetType.nestReelVideo,
        ownerId: 'creator-1',
        bytes: Uint8List.fromList([1, 2, 3]),
        filename: 'reel.mp4',
        mimeType: 'video/mp4',
      ),
      throwsA(isA<StorageUploadTimeoutException>()),
    );
  });

  test('maps complete-upload failure after object upload', () async {
    final repository = StorageRepository(
      _FakeStorageApiClient(failComplete: true),
      objectUploader: _FakeObjectUploader(),
    );

    await expectLater(
      repository.uploadBytes(
        assetType: LifeNestStorageAssetType.nestReelThumbnail,
        ownerId: 'creator-1',
        bytes: Uint8List.fromList([1, 2, 3]),
        filename: 'thumb.png',
        mimeType: 'image/png',
      ),
      throwsA(isA<StorageUploadCompleteException>()),
    );
  });
}

class _FakeStorageApiClient extends ApiClient {
  _FakeStorageApiClient({this.failComplete = false})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final bool failComplete;
  final postPaths = <String>[];
  final getPaths = <String>[];
  Map<String, Object?>? lastUploadUrlBody;
  Map<String, Object?>? lastCompleteBody;

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    postPaths.add(path);
    final mappedBody = body is Map<String, Object?>
        ? body
        : Map<String, Object?>.from(body as Map);

    if (path == LifeNestApiEndpoints.storageUploadUrl) {
      lastUploadUrlBody = mappedBody;
      return _response(path, _uploadUrlResponse(mappedBody));
    }

    if (path == LifeNestApiEndpoints.storageComplete) {
      if (failComplete) {
        throw ApiRequestException(
          _response(path, {'message': 'complete failed'}, statusCode: 409),
        );
      }
      lastCompleteBody = mappedBody;
      return _response(path, {
        'asset': {
          ..._assetJsonFromComplete(mappedBody),
          'status': 'uploaded',
          'completedAt': '2026-06-04T10:01:00.000Z',
        },
        'providerInterface': {'provider': 'local', 'status': 'configured'},
      });
    }

    return _response(path, const <String, Object?>{});
  }

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    getPaths.add(path);
    return _response(path, {
      'asset': _assetJson(),
      'download': {
        'provider': 'local',
        'operation': 'download',
        'bucket': 'lifenest-private',
        'objectKey': 'media/private/avatar/user-1/hash.png',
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

  ApiResponse _response(String path, Object? body, {int statusCode = 200}) {
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: statusCode,
      headers: const <String, List<String>>{},
      body: body,
      rawBody: '',
    );
  }

  Map<String, Object?> _uploadUrlResponse(Map<String, Object?> body) {
    final asset = _assetJsonFromRequest(body);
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
      'policy': {
        'provider': 'local',
        'upload': {'requireSha256Checksum': true},
      },
      'providerInterface': {'provider': 'local', 'status': 'configured'},
    };
  }

  Map<String, Object?> _assetJsonFromRequest(Map<String, Object?> body) {
    final assetType = body['assetType']?.toString() ?? 'avatar';
    final ownerId = body['ownerId']?.toString() ?? 'owner';
    final sha256 = body['sha256']?.toString() ?? 'hash';
    final visibility = body['visibility']?.toString() ?? 'private';
    return {
      'id': 'asset-$assetType',
      'assetType': assetType,
      'ownerId': ownerId,
      'provider': 'local',
      'bucket': visibility == 'public' ? 'lifenest-public' : 'lifenest-private',
      'objectKey': 'media/$visibility/$assetType/$ownerId/$sha256',
      'visibility': visibility,
      'sha256': sha256,
      'mimeType': body['mimeType'],
      'sizeBytes': body['sizeBytes'],
      'filename': body['filename'],
      'status': 'upload_url_issued',
      'scanStatus': 'required',
      'moderationStatus': 'pending',
      'metadata': body['metadata'],
      'createdAt': '2026-06-04T10:00:00.000Z',
      'updatedAt': '2026-06-04T10:00:00.000Z',
    };
  }

  Map<String, Object?> _assetJsonFromComplete(Map<String, Object?> body) {
    return {
      ..._assetJson(),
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

  Map<String, Object?> _assetJson() {
    return {
      'id': 'asset-avatar',
      'assetType': 'avatar',
      'ownerId': 'user-1',
      'provider': 'local',
      'bucket': 'lifenest-private',
      'objectKey': 'media/private/avatar/user-1/hash.png',
      'visibility': 'private',
      'sha256': 'hash',
      'mimeType': 'image/png',
      'sizeBytes': 12,
      'filename': 'avatar.png',
      'status': 'uploaded',
      'scanStatus': 'required',
      'moderationStatus': 'pending',
      'createdAt': '2026-06-04T10:00:00.000Z',
      'updatedAt': '2026-06-04T10:01:00.000Z',
    };
  }
}

class _FakeObjectUploader implements StorageObjectUploader {
  _FakeObjectUploader({
    this.statusCode = 200,
    this.error,
    this.cancelDuringUpload = false,
  });

  final int statusCode;
  final Object? error;
  final bool cancelDuringUpload;
  final urls = <String>[];
  final headers = <Map<String, String>>[];
  final uploadedBytes = <Uint8List>[];

  @override
  Future<StorageObjectUploadResponse> upload(
    StorageSignedUrl upload,
    Uint8List bytes, {
    Duration timeout = const Duration(seconds: 45),
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) async {
    if (cancelDuringUpload) {
      cancelToken?.cancel();
    }
    cancelToken?.throwIfCancelled();
    if (error case final thrown?) {
      // ignore: only_throw_errors
      throw thrown;
    }

    urls.add(upload.url);
    headers.add(upload.requiredHeaders);
    uploadedBytes.add(bytes);
    onProgress?.call(
      StorageUploadProgress(bytesSent: 0, totalBytes: bytes.length),
    );
    onProgress?.call(
      StorageUploadProgress(bytesSent: bytes.length, totalBytes: bytes.length),
    );
    return StorageObjectUploadResponse(
      statusCode: statusCode,
      rawBody: statusCode == 200 ? '' : 'upload failed',
    );
  }
}
