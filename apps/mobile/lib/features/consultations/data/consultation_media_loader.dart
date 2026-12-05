import 'consultation_livekit_connector.dart' deferred as livekit_media;
import 'consultation_media_connector.dart';

Future<ConsultationMediaConnector> loadDefaultConsultationMediaConnector() {
  return livekit_media.loadLibrary().then(
    (_) => livekit_media.createLiveKitConsultationMediaConnector(),
  );
}
