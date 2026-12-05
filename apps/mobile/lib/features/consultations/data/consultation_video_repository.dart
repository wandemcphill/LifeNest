import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import 'care_record_source.dart';

/// Video entry for a consultation room.
///
/// The room id is `consult-{consultationId}`. A usable token comes from
/// `POST /rooms/:id/media-token`, then `POST /livekit/token` if that route
/// has no token. Callers attach media only after a token and server URL.
class ConsultationVideoRepository {
  ConsultationVideoRepository(this.client);

  final ApiClient client;

  static String roomIdForConsultation(String consultationId) {
    return 'consult-${consultationId.trim()}';
  }

  Future<ConsultationMediaSession> requestMediaToken({
    required String consultationId,
    String participantId = 'member',
    String role = 'patient',
  }) async {
    final roomId = roomIdForConsultation(consultationId);
    final response = await client.post(
      LifeNestApiEndpoints.roomMediaToken(roomId),
      body: {
        'actorId': participantId,
        'userId': participantId,
        'role': role,
        'consultationId': consultationId,
        'roomId': roomId,
      },
    );
    return ConsultationMediaSession.fromToken(
      consultationId: consultationId,
      roomId: roomId,
      role: role,
      json: ApiJson.map(response.body),
    );
  }

  Future<ConsultationMediaSession> requestLiveKitToken({
    required String consultationId,
    String participantId = 'member',
    String role = 'patient',
  }) async {
    final roomId = roomIdForConsultation(consultationId);
    final response = await client.post(
      LifeNestApiEndpoints.livekitToken,
      body: {
        'room': roomId,
        'roomName': roomId,
        'identity': participantId,
        'userId': participantId,
        'role': role,
        'consultationId': consultationId,
      },
    );
    return ConsultationMediaSession.fromToken(
      consultationId: consultationId,
      roomId: roomId,
      role: role,
      json: ApiJson.map(response.body),
    );
  }

  /// Requests a media token and returns a failure when neither route issues one.
  ///
  /// A failure is not a connected session.
  Future<ConsultationMediaSession> openSession({
    required String consultationId,
    String participantId = 'member',
    String role = 'patient',
  }) async {
    final id = consultationId.trim();
    if (id.isEmpty) {
      return ConsultationMediaSession.unavailable(
        consultationId: id,
        statusLine:
            'A consultation id is required before a media token can be requested.',
      );
    }

    final failures = <String>[];
    try {
      final session = await requestMediaToken(
        consultationId: id,
        participantId: participantId,
        role: role,
      );
      if (session.canAttach) {
        return session;
      }
      failures.add(session.statusLine);
    } catch (error) {
      failures.add(_mediaFailureText(error));
    }

    try {
      final session = await requestLiveKitToken(
        consultationId: id,
        participantId: participantId,
        role: role,
      );
      if (session.canAttach) {
        return session;
      }
      failures.add(session.statusLine);
    } catch (error) {
      failures.add(_mediaFailureText(error));
    }

    return ConsultationMediaSession.unavailable(
      consultationId: id,
      statusLine: 'Media token failed. ${failures.join(' ')}'.trim(),
    );
  }

  Future<ConsultationMediaSession> sessionWithFallback({
    required String consultationId,
    String participantId = 'member',
    String role = 'patient',
  }) {
    return openSession(
      consultationId: consultationId,
      participantId: participantId,
      role: role,
    );
  }
}

String _mediaFailureText(Object error) {
  if (error is ApiRequestException) {
    return apiFailureText(
      error,
      fallback: 'Media token failed (${error.response.statusCode}).',
    );
  }
  return 'Media token failed.';
}

class ConsultationMediaSession {
  const ConsultationMediaSession({
    required this.consultationId,
    required this.roomId,
    required this.role,
    required this.tokenIssued,
    required this.statusLine,
    this.token = '',
    this.serverUrl = '',
    this.expiresAt = '',
    this.provider = '',
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final String consultationId;
  final String roomId;
  final String role;
  final bool tokenIssued;
  final String token;
  final String statusLine;

  bool get canAttach => tokenIssued && token.isNotEmpty && serverUrl.isNotEmpty;
  final String serverUrl;
  final String expiresAt;
  final String provider;
  final CareRecordSource source;
  final String? fallbackReason;

  factory ConsultationMediaSession.fromToken({
    required String consultationId,
    required String roomId,
    required String role,
    required Map<String, Object?> json,
  }) {
    final token = ApiJson.stringValue(json['token']).trim();
    final serverUrl = ApiJson.stringValue(json['serverUrl']).trim();
    final issued = token.isNotEmpty;
    final resolvedRoom = ApiJson.stringValue(json['roomName'], roomId);
    final statusLine = !issued
        ? 'The media route responded without a token.'
        : serverUrl.isEmpty
        ? 'A media token was returned without a server URL.'
        : 'Media token is ready. The room is not connected until it attaches.';
    return ConsultationMediaSession(
      consultationId: consultationId,
      roomId: resolvedRoom.isEmpty ? roomId : resolvedRoom,
      role: ApiJson.stringValue(json['role'], role),
      tokenIssued: issued,
      token: token,
      serverUrl: serverUrl,
      expiresAt: ApiJson.stringValue(json['expiresAt']),
      provider: ApiJson.stringValue(json['provider']),
      statusLine: statusLine,
    );
  }

  factory ConsultationMediaSession.unavailable({
    required String consultationId,
    required String statusLine,
  }) {
    return ConsultationMediaSession(
      consultationId: consultationId,
      roomId: ConsultationVideoRepository.roomIdForConsultation(consultationId),
      role: 'patient',
      tokenIssued: false,
      statusLine: statusLine,
      source: CareRecordSource.live,
      fallbackReason: 'token_unavailable',
    );
  }

  factory ConsultationMediaSession.pending({
    required String consultationId,
    String statusLine = 'Preparing the session. Controls stay available.',
  }) {
    return ConsultationMediaSession(
      consultationId: consultationId,
      roomId: ConsultationVideoRepository.roomIdForConsultation(consultationId),
      role: 'patient',
      tokenIssued: false,
      statusLine: statusLine,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'pending',
    );
  }

  factory ConsultationMediaSession.demo({
    required String consultationId,
    String role = 'patient',
    String reason = 'demo_seed',
  }) {
    final roomId = ConsultationVideoRepository.roomIdForConsultation(
      consultationId,
    );
    return ConsultationMediaSession(
      consultationId: consultationId,
      roomId: roomId,
      role: role,
      tokenIssued: false,
      provider: 'unavailable',
      statusLine:
          'Media token could not be issued for $roomId. This is not a connected session.',
      source: CareRecordSource.offlineFallback,
      fallbackReason: reason,
    );
  }
}
