import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/storage/storage.dart';

class ReplayStatuses {
  static const queued = 'queued';
  static const processing = 'processing';
  static const ready = 'ready';
  static const archived = 'archived';
  static const failed = 'failed';

  static const all = <String>[queued, processing, ready, archived, failed];

  const ReplayStatuses._();
}

class ReplayRepository {
  final ApiClient _apiClient;
  final StorageRepository? _storageRepository;

  const ReplayRepository(
    this._apiClient, {
    StorageRepository? storageRepository,
  }) : _storageRepository = storageRepository;

  StorageRepository get _storageRepositoryOrDefault =>
      _storageRepository ?? StorageRepository(_apiClient);

  Future<List<ReplayRecord>> listReplays({String? roomId}) async {
    final response = await _apiClient.get(
      LifeNestApiRoutes.replays,
      queryParameters: {'roomId': roomId},
    );

    return ApiJson.mapList(
      response.body,
    ).map(ReplayRecord.fromJson).toList(growable: false);
  }

  Future<ReplayRecord> getReplay(String replayId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.replay(replayId),
    );

    return ReplayRecord.fromJson(ApiJson.map(response.body));
  }

  Future<ReplayRecord> saveReplay(SaveReplayRequest request) async {
    final response = await _apiClient.post(
      LifeNestApiRoutes.replays,
      body: request.toJson(),
    );

    return ReplayRecord.fromJson(ApiJson.map(response.body));
  }

  Future<StorageUploadResult> uploadRoomRecording({
    required String ownerId,
    required String roomId,
    required StorageUploadFile file,
    String? recordingId,
    Map<String, Object?> metadata = const <String, Object?>{},
    StorageUploadCancelToken? cancelToken,
    void Function(StorageUploadProgress progress)? onProgress,
  }) {
    return _storageRepositoryOrDefault.uploadFile(
      assetType: LifeNestStorageAssetType.roomRecording,
      ownerId: ownerId,
      file: file,
      visibility: LifeNestStorageVisibility.private,
      metadata: {
        'surface': 'room_recording',
        'roomId': roomId,
        if (recordingId != null && recordingId.trim().isNotEmpty)
          'recordingId': recordingId.trim(),
        ...metadata,
      },
      cancelToken: cancelToken,
      onProgress: onProgress,
      requestDownloadUrl: true,
    );
  }

  Future<ReplayRecord> processReplay(String replayId) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.replayProcess(replayId),
    );

    return ReplayRecord.fromJson(ApiJson.map(response.body));
  }

  Future<ReplayRecord> archiveReplay(String replayId) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.replayArchive(replayId),
    );

    return ReplayRecord.fromJson(ApiJson.map(response.body));
  }

  Future<ReplayRecord> workerProcessReplay(String replayId) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.replayWorkerProcess(replayId),
    );

    return ReplayRecord.fromJson(ApiJson.map(response.body));
  }

  Future<List<ReplayJob>> listReplayJobs() async {
    final response = await _apiClient.get('${LifeNestApiRoutes.replays}/jobs');

    return ApiJson.mapList(
      response.body,
    ).map(ReplayJob.fromJson).toList(growable: false);
  }
}

class SaveReplayRequest {
  final String roomId;
  final String creatorId;
  final String title;
  final String? sourceUrl;
  final int? durationSeconds;

  const SaveReplayRequest({
    required this.roomId,
    required this.creatorId,
    required this.title,
    this.sourceUrl,
    this.durationSeconds,
  });

  Map<String, Object?> toJson() {
    return {
      'roomId': roomId,
      'creatorId': creatorId,
      'title': title,
      if (sourceUrl != null) 'sourceUrl': sourceUrl,
      if (durationSeconds != null) 'durationSeconds': durationSeconds,
    };
  }
}

class ReplayRecord {
  final String id;
  final String roomId;
  final String creatorId;
  final String title;
  final String status;
  final String jobId;
  final List<String> qualities;
  final String? sourceUrl;
  final int? durationSeconds;
  final String? event;
  final String platform;
  final String createdAt;
  final String updatedAt;
  final String? readyAt;
  final String? archivedAt;
  final String? replayReadyEvent;
  final ReplayTippingInfo? tipping;

  const ReplayRecord({
    required this.id,
    required this.roomId,
    required this.creatorId,
    required this.title,
    required this.status,
    required this.jobId,
    required this.qualities,
    required this.platform,
    required this.createdAt,
    required this.updatedAt,
    this.sourceUrl,
    this.durationSeconds,
    this.event,
    this.readyAt,
    this.archivedAt,
    this.replayReadyEvent,
    this.tipping,
  });

  factory ReplayRecord.fromJson(Map<String, Object?> json) {
    final tippingJson = ApiJson.optionalMap(json['tipping']);

    return ReplayRecord(
      id: ApiJson.stringValue(json['id']),
      roomId: ApiJson.stringValue(json['roomId']),
      creatorId: ApiJson.stringValue(json['creatorId']),
      title: ApiJson.stringValue(json['title']),
      status: ApiJson.stringValue(json['status']),
      jobId: ApiJson.stringValue(json['jobId']),
      qualities: ApiJson.stringList(json['qualities']),
      sourceUrl: ApiJson.optionalString(json['sourceUrl']),
      durationSeconds: json['durationSeconds'] == null
          ? null
          : ApiJson.intValue(json['durationSeconds']),
      event: ApiJson.optionalString(json['event']),
      platform: ApiJson.stringValue(json['platform'], 'LifeNest'),
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
      readyAt: ApiJson.optionalString(json['readyAt']),
      archivedAt: ApiJson.optionalString(json['archivedAt']),
      replayReadyEvent: ApiJson.optionalString(json['replayReadyEvent']),
      tipping: tippingJson == null
          ? null
          : ReplayTippingInfo.fromJson(tippingJson),
    );
  }
}

class ReplayTippingInfo {
  final String label;
  final String action;
  final List<String> providers;

  const ReplayTippingInfo({
    required this.label,
    required this.action,
    required this.providers,
  });

  factory ReplayTippingInfo.fromJson(Map<String, Object?> json) {
    return ReplayTippingInfo(
      label: ApiJson.stringValue(json['label']),
      action: ApiJson.stringValue(json['action']),
      providers: ApiJson.stringList(json['providers']),
    );
  }
}

class ReplayJob {
  final String id;
  final String replayId;
  final String status;
  final int attempts;
  final Map<String, Object?> payload;
  final List<String> events;
  final String createdAt;
  final String updatedAt;
  final String? error;

  const ReplayJob({
    required this.id,
    required this.replayId,
    required this.status,
    required this.attempts,
    required this.payload,
    required this.events,
    required this.createdAt,
    required this.updatedAt,
    this.error,
  });

  factory ReplayJob.fromJson(Map<String, Object?> json) {
    return ReplayJob(
      id: ApiJson.stringValue(json['id']),
      replayId: ApiJson.stringValue(json['replayId']),
      status: ApiJson.stringValue(json['status']),
      attempts: ApiJson.intValue(json['attempts']),
      payload: ApiJson.map(json['payload']),
      events: ApiJson.stringList(json['events']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
      error: ApiJson.optionalString(json['error']),
    );
  }
}
