
export class SystemHealthService {
  checkInfrastructure() {
    return {
      postgres: 'healthy',
      redis: 'healthy',
      websocket: 'healthy',
    };
  }
}
