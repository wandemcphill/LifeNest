import 'package:flutter/widgets.dart';
import 'package:livekit_client/livekit_client.dart';

import 'consultation_media_connector.dart';

ConsultationMediaConnector createLiveKitConsultationMediaConnector() {
  return const LiveKitConsultationMediaConnector();
}

class LiveKitConsultationMediaConnector implements ConsultationMediaConnector {
  const LiveKitConsultationMediaConnector();

  @override
  Future<ConsultationMediaLink> connect({
    required String serverUrl,
    required String token,
  }) async {
    final room = Room();
    try {
      await room.connect(serverUrl, token);
    } catch (error) {
      await room.disconnect();
      rethrow;
    }
    return _LiveKitMediaLink(room);
  }
}

class _LiveKitMediaLink extends ConsultationMediaLink {
  _LiveKitMediaLink(this._room);

  final Room _room;

  @override
  Future<void> setMicrophoneEnabled(bool enabled) async {
    final participant = _room.localParticipant;
    if (participant == null) {
      throw StateError('Local media tracks are not attached.');
    }
    await participant.setMicrophoneEnabled(enabled);
  }

  @override
  Future<void> setCameraEnabled(bool enabled) async {
    final participant = _room.localParticipant;
    if (participant == null) {
      throw StateError('Local media tracks are not attached.');
    }
    await participant.setCameraEnabled(enabled);
  }

  @override
  Future<void> disconnect() => _room.disconnect();

  @override
  Widget? buildRemoteView() {
    for (final participant in _room.remoteParticipants.values) {
      for (final publication in participant.videoTrackPublications) {
        final track = publication.track;
        if (track != null) {
          return VideoTrackRenderer(track);
        }
      }
    }
    return null;
  }

  @override
  Widget? buildLocalView() {
    final participant = _room.localParticipant;
    if (participant == null) {
      return null;
    }
    for (final publication in participant.videoTrackPublications) {
      final track = publication.track;
      if (track != null) {
        return VideoTrackRenderer(track);
      }
    }
    return null;
  }
}
