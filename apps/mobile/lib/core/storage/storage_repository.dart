import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:crypto/crypto.dart' as crypto;

import '../network/api_client.dart';
import '../network/api_json.dart';
import '../network/lifenest_api_contracts.dart';

enum LifeNestStorageAssetType {
  avatar('avatar'),
  consultationAttachment('consultation_attachment'),
  credentialDocument('credential_document'),
  chatAttachment('chat_attachment'),
  nestReelVideo('nestreel_video'),
  nestReelThumbnail('nestreel_thumbnail'),
  roomRecording('room_recording');

  final String wireName;

  const LifeNestStorageAssetType(this.wireName);
}

enum LifeNestStorageVisibility {
  private('private'),
  public('public');

  final String wireName;

  const LifeNestStorageVisibility(this.wireName);
}

class StorageUploadProgress {
  const StorageUploadProgress({
    required this.bytesSent,
    required this.totalBytes,
  });

  final int bytesSent;
  final int totalBytes;

  double get fraction {
    if (totalBytes <= 0) {
      return 0;
    }

    return (bytesSent / totalBytes).clamp(0, 1).toDouble();
  }
}

class StorageUploadCancelToken {
  bool _cancelled = false;

  bool get isCancelled => _cancelled;

  void cancel() {
    _cancelled = true;
  }

  void throwIfCancelled() {
    if (_cancelled) {
      throw const StorageUploadCancelledException();
    }
  }
}

class StorageUploadException implements Exception {
  const StorageUploadException(this.message, {this.cause});

  final String message;
  final Object? cause;

  @override
  String toString() {
    return cause == null
        ? 'StorageUploadException: $message'
        : 'StorageUploadException: $message ($cause)';
  }
}

class StorageUploadCancelledException extends StorageUploadException {
  const StorageUploadCancelledException() : super('The upload was cancelled.');
}

class StorageUploadTimeoutException extends StorageUploadException {
  const StorageUploadTimeoutException(Object cause)
    : super('The upload timed out.', cause: cause);
}

class StorageUploadUrlExpiredException extends StorageUploadException {
  const StorageUploadUrlExpiredException({Object? cause})
    : super(
        'The upload URL expired before the upload completed.',
        cause: cause,
      );
}

class StorageUploadCompleteException extends StorageUploadException {
  const StorageUploadCompleteException(Object cause)
    : super(
        'The upload completed locally but the API could not persist it.',
        cause: cause,
      );
}

class StorageUploadFile {
  const StorageUploadFile({
    required this.bytes,
    required this.filename,
    required this.mimeType,
  });

  final Uint8List bytes;
  final String filename;
  final String mimeType;

  int get sizeBytes => bytes.length;

  static Future<StorageUploadFile> fromFile(
    File file, {
    String? filename,
    String? mimeType,
  }) async {
    final resolvedFilename =
        _cleanText(filename) ??
        (file.uri.pathSegments.isEmpty ? 'upload' : file.uri.pathSegments.last);
    return StorageUploadFile(
      bytes: await file.readAsBytes(),
      filename: resolvedFilename,
      mimeType: mimeType ?? inferMimeType(resolvedFilename),
    );
  }
}

class StorageAsset {
  const StorageAsset({
    required this.id,
    required this.assetType,
    required this.ownerId,
    required this.provider,
    required this.bucket,
    required this.objectKey,
    required this.visibility,
    required this.sha256,
    required this.mimeType,
    required this.status,
    required this.scanStatus,
    required this.moderationStatus,
    required this.createdAt,
    required this.updatedAt,
    this.sizeBytes,
    this.filename,
    this.metadata,
    this.completedAt,
  });

  final String id;
  final String assetType;
  final String ownerId;
  final String provider;
  final String bucket;
  final String objectKey;
  final String visibility;
  final String sha256;
  final String mimeType;
  final String status;
  final String scanStatus;
  final String moderationStatus;
  final String createdAt;
  final String updatedAt;
  final int? sizeBytes;
  final String? filename;
  final Map<String, Object?>? metadata;
  final String? completedAt;

  factory StorageAsset.fromJson(Object? value) {
    final json = ApiJson.map(value);
    return StorageAsset(
      id: ApiJson.stringValue(json['id']),
      assetType: ApiJson.stringValue(json['assetType']),
      ownerId: ApiJson.stringValue(json['ownerId']),
      provider: ApiJson.stringValue(json['provider']),
      bucket: ApiJson.stringValue(json['bucket']),
      objectKey: ApiJson.stringValue(json['objectKey']),
      visibility: ApiJson.stringValue(json['visibility']),
      sha256: ApiJson.stringValue(json['sha256']),
      mimeType: ApiJson.stringValue(json['mimeType']),
      status: ApiJson.stringValue(json['status']),
      scanStatus: ApiJson.stringValue(json['scanStatus']),
      moderationStatus: ApiJson.stringValue(json['moderationStatus']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
      sizeBytes: json['sizeBytes'] == null
          ? null
          : ApiJson.intValue(json['sizeBytes']),
      filename: ApiJson.optionalString(json['filename']),
      metadata: ApiJson.optionalMap(json['metadata']),
      completedAt: ApiJson.optionalString(json['completedAt']),
    );
  }
}

class StorageSignedUrl {
  const StorageSignedUrl({
    required this.provider,
    required this.operation,
    required this.bucket,
    required this.objectKey,
    required this.visibility,
    required this.expiresInSeconds,
    required this.method,
    required this.url,
    required this.status,
    required this.requiredHeaders,
  });

  final String provider;
  final String operation;
  final String bucket;
  final String objectKey;
  final String visibility;
  final int expiresInSeconds;
  final String method;
  final String url;
  final String status;
  final Map<String, String> requiredHeaders;

  factory StorageSignedUrl.fromJson(Object? value) {
    final json = ApiJson.map(value);
    final headers = ApiJson.map(json['requiredHeaders']);
    return StorageSignedUrl(
      provider: ApiJson.stringValue(json['provider']),
      operation: ApiJson.stringValue(json['operation']),
      bucket: ApiJson.stringValue(json['bucket']),
      objectKey: ApiJson.stringValue(json['objectKey']),
      visibility: ApiJson.stringValue(json['visibility']),
      expiresInSeconds: ApiJson.intValue(json['expiresInSeconds']),
      method: ApiJson.stringValue(json['method'], 'PUT'),
      url: ApiJson.stringValue(json['url']),
      status: ApiJson.stringValue(json['status']),
      requiredHeaders: Map<String, String>.unmodifiable(
        headers.map((key, value) => MapEntry(key, value?.toString() ?? '')),
      ),
    );
  }
}

class StorageUploadUrlResponse {
  const StorageUploadUrlResponse({
    required this.asset,
    required this.upload,
    required this.policy,
    required this.providerInterface,
  });

  final StorageAsset asset;
  final StorageSignedUrl upload;
  final Map<String, Object?> policy;
  final Map<String, Object?> providerInterface;

  factory StorageUploadUrlResponse.fromJson(Object? value) {
    final json = ApiJson.map(value);
    return StorageUploadUrlResponse(
      asset: StorageAsset.fromJson(json['asset']),
      upload: StorageSignedUrl.fromJson(json['upload']),
      policy: ApiJson.map(json['policy']),
      providerInterface: ApiJson.map(json['providerInterface']),
    );
  }
}

class StorageCompleteUploadResponse {
  const StorageCompleteUploadResponse({
    required this.asset,
    required this.providerInterface,
  });

  final StorageAsset asset;
  final Map<String, Object?> providerInterface;

  factory StorageCompleteUploadResponse.fromJson(Object? value) {
    final json = ApiJson.map(value);
    return StorageCompleteUploadResponse(
      asset: StorageAsset.fromJson(json['asset']),
      providerInterface: ApiJson.map(json['providerInterface']),
    );
  }
}

class StorageDownloadUrlResponse {
  const StorageDownloadUrlResponse({
    required this.asset,
    required this.download,
    required this.providerInterface,
  });

  final StorageAsset asset;
  final StorageSignedUrl download;
  final Map<String, Object?> providerInterface;

  factory StorageDownloadUrlResponse.fromJson(Object? value) {
    final json = ApiJson.map(value);
    return StorageDownloadUrlResponse(
      asset: StorageAsset.fromJson(json['asset']),
      download: StorageSignedUrl.fromJson(json['download']),
      providerInterface: ApiJson.map(json['providerInterface']),
    );
  }
}

class StorageUploadResult {
  const StorageUploadResult({
    required this.issued,
    required this.completed,
    this.download,
  });

  final StorageUploadUrlResponse issued;
  final StorageCompleteUploadResponse completed;
  final StorageDownloadUrlResponse? download;

  StorageAsset get asset => completed.asset;
}

class StorageObjectUploadResponse {
  const StorageObjectUploadResponse({
    required this.statusCode,
    this.rawBody = '',
  });

  final int statusCode;
  final String rawBody;

  bool get ok => statusCode >= HttpStatus.ok && statusCode < 300;
}

abstract class StorageObjectUploader {
  Future<StorageObjectUploadResponse> upload(
    StorageSignedUrl upload,
    Uint8List bytes, {
    Duration timeout,
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  });
}

class HttpStorageObjectUploader implements StorageObjectUploader {
  HttpStorageObjectUploader({HttpClient? httpClient})
    : _httpClient = httpClient ?? HttpClient();

  final HttpClient _httpClient;

  @override
  Future<StorageObjectUploadResponse> upload(
    StorageSignedUrl upload,
    Uint8List bytes, {
    Duration timeout = const Duration(seconds: 45),
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) async {
    cancelToken?.throwIfCancelled();

    final request = await _httpClient
        .openUrl(upload.method.toUpperCase(), Uri.parse(upload.url))
        .timeout(timeout);
    for (final entry in upload.requiredHeaders.entries) {
      if (entry.value.isNotEmpty) {
        request.headers.set(entry.key, entry.value);
      }
    }
    request.contentLength = bytes.length;

    onProgress?.call(
      StorageUploadProgress(bytesSent: 0, totalBytes: bytes.length),
    );
    var offset = 0;
    const chunkSize = 64 * 1024;
    while (offset < bytes.length) {
      if (cancelToken?.isCancelled ?? false) {
        request.abort();
        throw const StorageUploadCancelledException();
      }

      final nextOffset = offset + chunkSize > bytes.length
          ? bytes.length
          : offset + chunkSize;
      request.add(bytes.sublist(offset, nextOffset));
      offset = nextOffset;
      onProgress?.call(
        StorageUploadProgress(bytesSent: offset, totalBytes: bytes.length),
      );
    }

    final response = await request.close().timeout(timeout);
    final rawBody = await utf8DecodeResponse(response).timeout(timeout);
    return StorageObjectUploadResponse(
      statusCode: response.statusCode,
      rawBody: rawBody,
    );
  }
}

class StorageRepository {
  StorageRepository(this._apiClient, {StorageObjectUploader? objectUploader})
    : _objectUploader = objectUploader ?? HttpStorageObjectUploader();

  final ApiClient _apiClient;
  final StorageObjectUploader _objectUploader;

  Future<StorageUploadUrlResponse> requestUploadUrl({
    required LifeNestStorageAssetType assetType,
    required String ownerId,
    required String sha256,
    required String mimeType,
    required int sizeBytes,
    String? filename,
    LifeNestStorageVisibility? visibility,
    Map<String, Object?>? metadata,
    int? expiresInSeconds,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.storageUploadUrl,
      body: {
        'assetType': assetType.wireName,
        'ownerId': ownerId.trim(),
        'sha256': sha256.trim(),
        'mimeType': mimeType.trim(),
        'sizeBytes': sizeBytes,
        if (_cleanText(filename) case final value?) 'filename': value,
        if (visibility != null) 'visibility': visibility.wireName,
        if (metadata != null && metadata.isNotEmpty) 'metadata': metadata,
        if (expiresInSeconds != null) 'expiresInSeconds': expiresInSeconds,
      },
    );

    final parsed = StorageUploadUrlResponse.fromJson(response.body);
    if (parsed.upload.url.trim().isEmpty) {
      throw const StorageUploadException('The upload URL response was empty.');
    }
    return parsed;
  }

  Future<StorageCompleteUploadResponse> completeUpload({
    required String assetId,
    required String ownerId,
    required String bucket,
    required String objectKey,
    required String sha256,
    required String mimeType,
    required int sizeBytes,
    String? filename,
    Map<String, Object?>? metadata,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.storageComplete,
      body: {
        'assetId': assetId,
        'ownerId': ownerId.trim(),
        'bucket': bucket,
        'objectKey': objectKey,
        'sha256': sha256,
        'mimeType': mimeType,
        'sizeBytes': sizeBytes,
        if (_cleanText(filename) case final value?) 'filename': value,
        if (metadata != null && metadata.isNotEmpty) 'metadata': metadata,
      },
    );

    return StorageCompleteUploadResponse.fromJson(response.body);
  }

  Future<StorageDownloadUrlResponse> getDownloadUrl({
    required String assetId,
    required String ownerId,
    int? expiresInSeconds,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.storageDownloadUrl,
      queryParameters: {
        'assetId': assetId,
        'ownerId': ownerId.trim(),
        if (expiresInSeconds != null) 'expiresInSeconds': expiresInSeconds,
      },
    );

    return StorageDownloadUrlResponse.fromJson(response.body);
  }

  Future<StorageUploadResult> uploadFile({
    required LifeNestStorageAssetType assetType,
    required String ownerId,
    required StorageUploadFile file,
    LifeNestStorageVisibility? visibility,
    Map<String, Object?>? metadata,
    int? expiresInSeconds,
    Duration timeout = const Duration(seconds: 45),
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
    bool requestDownloadUrl = true,
  }) {
    return uploadBytes(
      assetType: assetType,
      ownerId: ownerId,
      bytes: file.bytes,
      filename: file.filename,
      mimeType: file.mimeType,
      visibility: visibility,
      metadata: metadata,
      expiresInSeconds: expiresInSeconds,
      timeout: timeout,
      cancelToken: cancelToken,
      onProgress: onProgress,
      requestDownloadUrl: requestDownloadUrl,
    );
  }

  Future<StorageUploadResult> uploadBytes({
    required LifeNestStorageAssetType assetType,
    required String ownerId,
    required Uint8List bytes,
    required String filename,
    required String mimeType,
    LifeNestStorageVisibility? visibility,
    Map<String, Object?>? metadata,
    int? expiresInSeconds,
    Duration timeout = const Duration(seconds: 45),
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
    bool requestDownloadUrl = true,
  }) async {
    cancelToken?.throwIfCancelled();

    final sha256 = crypto.sha256.convert(bytes).toString();
    final issued = await requestUploadUrl(
      assetType: assetType,
      ownerId: ownerId,
      sha256: sha256,
      mimeType: mimeType,
      sizeBytes: bytes.length,
      filename: filename,
      visibility: visibility,
      metadata: metadata,
      expiresInSeconds: expiresInSeconds,
    );

    cancelToken?.throwIfCancelled();
    final uploadResponse = await _uploadObject(
      issued.upload,
      bytes,
      timeout: timeout,
      cancelToken: cancelToken,
      onProgress: onProgress,
    );
    if (!uploadResponse.ok) {
      if (uploadResponse.statusCode == HttpStatus.forbidden ||
          uploadResponse.statusCode == HttpStatus.unauthorized) {
        throw StorageUploadUrlExpiredException(cause: uploadResponse.rawBody);
      }
      throw StorageUploadException(
        'Object upload failed with HTTP ${uploadResponse.statusCode}.',
        cause: uploadResponse.rawBody,
      );
    }

    cancelToken?.throwIfCancelled();
    final completed = await _completeAfterObjectUpload(
      issued: issued,
      ownerId: ownerId,
      sha256: sha256,
      mimeType: mimeType,
      sizeBytes: bytes.length,
      filename: filename,
      metadata: metadata,
    );

    final download = requestDownloadUrl
        ? await getDownloadUrl(assetId: completed.asset.id, ownerId: ownerId)
        : null;

    return StorageUploadResult(
      issued: issued,
      completed: completed,
      download: download,
    );
  }

  Future<StorageObjectUploadResponse> _uploadObject(
    StorageSignedUrl upload,
    Uint8List bytes, {
    required Duration timeout,
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) async {
    try {
      return await _objectUploader.upload(
        upload,
        bytes,
        timeout: timeout,
        cancelToken: cancelToken,
        onProgress: onProgress,
      );
    } on StorageUploadCancelledException {
      rethrow;
    } on TimeoutException catch (error) {
      throw StorageUploadTimeoutException(error);
    }
  }

  Future<StorageCompleteUploadResponse> _completeAfterObjectUpload({
    required StorageUploadUrlResponse issued,
    required String ownerId,
    required String sha256,
    required String mimeType,
    required int sizeBytes,
    required String filename,
    Map<String, Object?>? metadata,
  }) async {
    try {
      return await completeUpload(
        assetId: issued.asset.id,
        ownerId: ownerId,
        bucket: issued.asset.bucket,
        objectKey: issued.asset.objectKey,
        sha256: sha256,
        mimeType: mimeType,
        sizeBytes: sizeBytes,
        filename: filename,
        metadata: metadata,
      );
    } catch (error) {
      throw StorageUploadCompleteException(error);
    }
  }
}

Future<String> utf8DecodeResponse(HttpClientResponse response) {
  return utf8.decodeStream(response);
}

String inferMimeType(String filename) {
  final normalized = filename.toLowerCase();
  if (normalized.endsWith('.jpg') || normalized.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  if (normalized.endsWith('.png')) {
    return 'image/png';
  }
  if (normalized.endsWith('.pdf')) {
    return 'application/pdf';
  }
  if (normalized.endsWith('.mp4')) {
    return 'video/mp4';
  }
  if (normalized.endsWith('.mov') || normalized.endsWith('.qt')) {
    return 'video/quicktime';
  }
  return 'application/octet-stream';
}

String? _cleanText(String? value) {
  final text = value?.trim();
  if (text == null || text.isEmpty) {
    return null;
  }
  return text;
}
