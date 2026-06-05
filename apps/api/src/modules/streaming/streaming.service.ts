
export class StreamingService {
  createLiveChannel() {
    return {
      provider: 'livekit',
      status: 'created',
    };
  }
}
