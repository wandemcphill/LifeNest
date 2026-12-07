import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import 'care_record_source.dart';

/// Video entry for a consultation room.
///
/// The room id comes from the booking. A usable token comes only from
/// `POST /rooms/:id/media-token`. Callers attach media only after a token
/// and server URL.
class ConsultationVideoRepository {
  ConsultationVideoRepository(this.client);

  final ApiClient client;

  static String roomIdForConsultation(String consultationId, {String? roomId}) {
    final explicit = roomId?.trim() ?? '';
    if (explicit.isNotEmpty) {
      return explicit;
    }
    return '';
  }

  Future<String> ensureRoom({
    required String consultationId,
    required String patientId,
    required String professionalId,
    String? roomId,
  }) async {
    final existing = roomId?.trim() ?? '';
    if (existing.isNotEmpty) {
      return existing;
    }
    final patient = patientId.trim();
    final professional = professionalId.trim();
    if (patient.isEmpty || professional.isEmpty) {
      throw StateError('A video room needs a patient and a professional.');
    }
    final response = await client.post(
      LifeNestApiRoutes.rooms,
      body: {
        'type': 'consultation',
        'healthcareType': 'consultation',
        'title': 'LifeNest Consultation Room',
        'patientId': patient,
        'professionalId': professional,
        'providerId': professional,
        'hostId': professional,
        'consultationId': consultationId.trim(),
        'actorId': patient,
      },
    );
    final created = ApiJson.stringValue(ApiJson.map(response.body)['id']).trim();
    if (created.isEmpty) {
      throw StateError('The room route did not return an id.');
    }
    return created;
  }

  Future<ConsultationMediaSession> requestMediaToken({
    required String consultationId,
    required String roomId,
    String participantId = 'member',
    String role = 'patient',
  }) async {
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

  /// Requests a media token. A failure is not a connected session.
  Future<ConsultationMediaSession> openSession({
    required String consultationId,
    String? roomId,
    String patientId = '',
    String professionalId = '',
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

    String resolvedRoom = roomId?.trim() ?? '';
    if (resolvedRoom.isEmpty) {
      try {
        resolvedRoom = await ensureRoom(
          consultationId: id,
          patientId: patientId,
          professionalId: professionalId,
        );
      } catch (error) {
        return ConsultationMediaSession.unavailable(
          consultationId: id,
          statusLine: _mediaFailureText(error),
        );
      }
    }

    try {
      return await requestMediaToken(
        consultationId: id,
        roomId: resolvedRoom,
        participantId: participantId,
        role: role,
      );
    } catch (error) {
      return ConsultationMediaSession.unavailable(
        consultationId: id,
        roomId: resolvedRoom,
        statusLine: 'Media token failed. ${_mediaFailureText(error)}'.trim(),
      );
    }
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
    String roomId = '',
  }) {
    return ConsultationMediaSession(
      consultationId: consultationId,
      roomId: roomId,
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
      roomId: '',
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
    String roomId = '',
  }) {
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
