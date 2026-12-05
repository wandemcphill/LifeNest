import 'package:flutter/widgets.dart';

/// Attaches mute, camera, and disconnect to a real media room.
abstract class ConsultationMediaLink {
  Future<void> setMicrophoneEnabled(bool enabled);
  Future<void> setCameraEnabled(bool enabled);
  Future<void> disconnect();

  Widget? buildRemoteView() => null;

  Widget? buildLocalView() => null;
}

abstract class ConsultationMediaConnector {
  Future<ConsultationMediaLink> connect({
    required String serverUrl,
    required String token,
  });
}
