
export class EscalationSystem {
  escalateRiskLevel(level: string) {
    return {
      escalationLevel: level,
      notifyModerators: true,
    };
  }
}
