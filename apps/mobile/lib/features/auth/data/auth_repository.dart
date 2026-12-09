import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/network/security_pin_header.dart';

class LifeNestAuthRepository {
  LifeNestAuthRepository(this.client);

  final ApiClient client;

  Future<LifeNestAuthSession> register(LifeNestRegisterRequest request) async {
    final response = await client.post(
      LifeNestApiEndpoints.authRegister,
      body: request.toJson(),
    );
    return LifeNestAuthSession.fromJson(ApiJson.map(response.body));
  }

  Future<LifeNestAuthSession> login(LifeNestLoginRequest request) async {
    final response = await client.post(
      LifeNestApiEndpoints.authLogin,
      body: request.toJson(),
    );
    return LifeNestAuthSession.fromJson(ApiJson.map(response.body));
  }

  Future<LifeNestOtpChallenge> requestOtp({
    required String email,
    String purpose = 'verify_contact',
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.authOtpRequest,
      body: {'email': email, 'purpose': purpose},
    );
    return LifeNestOtpChallenge.fromJson(ApiJson.map(response.body));
  }

  Future<LifeNestOtpVerification> verifyOtp({
    required String email,
    required String code,
    String purpose = 'verify_contact',
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.authOtpVerify,
      body: {'email': email, 'code': code, 'purpose': purpose},
    );
    return LifeNestOtpVerification.fromJson(ApiJson.map(response.body));
  }

  Future<LifeNestAuthSession> refresh({
    required String refreshToken,
    LifeNestDeviceDescriptor? device,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.authRefresh,
      body: {
        'refreshToken': refreshToken,
        if (device != null) 'device': device.toJson(),
      },
    );
    return LifeNestAuthSession.fromJson(ApiJson.map(response.body));
  }

  Future<void> logout(String refreshToken) async {
    await client.post(
      LifeNestApiEndpoints.authLogout,
      body: {'refreshToken': refreshToken},
    );
  }

  Future<LifeNestRecoveryChallenge> startRecovery(String email) async {
    final response = await client.post(
      LifeNestApiEndpoints.authRecoveryStart,
      body: {'email': email},
    );
    return LifeNestRecoveryChallenge.fromJson(ApiJson.map(response.body));
  }

  Future<LifeNestAuthSession> completeRecovery(
    LifeNestRecoveryCompleteRequest request,
  ) async {
    final response = await client.post(
      LifeNestApiEndpoints.authRecoveryComplete,
      body: request.toJson(),
    );
    return LifeNestAuthSession.fromJson(ApiJson.map(response.body));
  }

  Future<LifeNestPinVerification> verifyPin({
    required String pin,
    String purpose = 'protected_action',
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.authPinVerify,
      body: {'pin': pin, 'purpose': purpose},
    );
    return LifeNestPinVerification.fromJson(ApiJson.map(response.body));
  }

  Future<Map<String, Object?>> updateBiometricPreference({
    required bool enabled,
    LifeNestDeviceDescriptor? device,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.authBiometricPreference,
      body: {'enabled': enabled, if (device != null) 'device': device.toJson()},
    );
    return ApiJson.map(response.body);
  }

  Future<List<LifeNestTrustedDevice>> listTrustedDevices() async {
    final response = await client.get(LifeNestApiEndpoints.authTrustedDevices);
    final body = response.body;
    final rows = body is Iterable ? body : ApiJson.map(body)['devices'];
    return ApiJson.mapList(
      rows,
    ).map(LifeNestTrustedDevice.fromJson).toList(growable: false);
  }

  Future<void> revokeTrustedDevice(String trustedDeviceId) async {
    await client.post(
      LifeNestApiEndpoints.authRevokeTrustedDevice(trustedDeviceId),
    );
  }

  Future<List<LifeNestDeviceSession>> listDeviceSessions(String userId) async {
    final response = await client.get(LifeNestApiEndpoints.authUserSessions(userId));
    final body = response.body;
    final rows = body is Iterable ? body : ApiJson.map(body)['sessions'];
    return ApiJson.mapList(rows).map(LifeNestDeviceSession.fromJson).toList(growable: false);
  }

  Future<void> revokeDeviceSessions(String userId) async {
    await client.post(LifeNestApiEndpoints.authRevokeUserSessions(userId));
  }

  Future<int> updateRecoveryCredentials({
    required List<LifeNestRecoveryQuestionSetup> recoveryQuestions,
    required String pin,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.authRecoveryCredentials,
      headers: securityPinHeaders(pin),
      body: {
        'recoveryQuestions': recoveryQuestions
            .map((question) => question.toJson())
            .toList(),
      },
    );
    return ApiJson.intValue(ApiJson.map(response.body)['questionCount']);
  }
}

class LifeNestRegisterRequest {
  const LifeNestRegisterRequest({
    required this.email,
    required this.password,
    required this.phoneNumber,
    required this.pin,
    required this.recoveryQuestions,
    this.fullName,
    this.device,
  });

  final String email;
  final String password;
  final String phoneNumber;
  final String pin;
  final String? fullName;
  final List<LifeNestRecoveryQuestionSetup> recoveryQuestions;
  final LifeNestDeviceDescriptor? device;

  Map<String, Object?> toJson() {
    return {
      'email': email,
      'password': password,
      'phoneNumber': phoneNumber,
      'pin': pin,
      if (fullName != null) 'fullName': fullName,
      'recoveryQuestions': recoveryQuestions
          .map((question) => question.toJson())
          .toList(),
      if (device != null) 'device': device!.toJson(),
    };
  }
}

class LifeNestLoginRequest {
  const LifeNestLoginRequest({
    required this.email,
    required this.password,
    this.device,
  });

  final String email;
  final String password;
  final LifeNestDeviceDescriptor? device;

  Map<String, Object?> toJson() {
    return {
      'email': email,
      'password': password,
      if (device != null) 'device': device!.toJson(),
    };
  }
}

class LifeNestRecoveryCompleteRequest {
  const LifeNestRecoveryCompleteRequest({
    required this.email,
    required this.pin,
    required this.newPassword,
    required this.answers,
    this.device,
  });

  final String email;
  final String pin;
  final String newPassword;
  final List<LifeNestRecoveryAnswer> answers;
  final LifeNestDeviceDescriptor? device;

  Map<String, Object?> toJson() {
    return {
      'email': email,
      'pin': pin,
      'newPassword': newPassword,
      'answers': answers.map((answer) => answer.toJson()).toList(),
      if (device != null) 'device': device!.toJson(),
    };
  }
}

class LifeNestRecoveryQuestionSetup {
  const LifeNestRecoveryQuestionSetup({
    required this.question,
    required this.answer,
  });

  final String question;
  final String answer;

  Map<String, Object?> toJson() {
    return {'question': question, 'answer': answer};
  }
}

class LifeNestRecoveryAnswer {
  const LifeNestRecoveryAnswer({
    required this.answer,
    this.questionId,
    this.question,
  });

  final String? questionId;
  final String? question;
  final String answer;

  Map<String, Object?> toJson() {
    return {
      if (questionId != null) 'questionId': questionId,
      if (question != null) 'question': question,
      'answer': answer,
    };
  }
}

class LifeNestDeviceDescriptor {
  const LifeNestDeviceDescriptor({
    this.deviceId,
    this.installId,
    this.deviceFingerprint,
    this.os,
    this.appVersion,
    this.ipRegion,
    this.biometricEnabled = false,
  });

  final String? deviceId;
  final String? installId;
  final String? deviceFingerprint;
  final String? os;
  final String? appVersion;
  final String? ipRegion;
  final bool biometricEnabled;

  Map<String, Object?> toJson() {
    return {
      if (deviceId != null) 'deviceId': deviceId,
      if (installId != null) 'installId': installId,
      if (deviceFingerprint != null) 'deviceFingerprint': deviceFingerprint,
      if (os != null) 'os': os,
      if (appVersion != null) 'appVersion': appVersion,
      if (ipRegion != null) 'ipRegion': ipRegion,
      'biometricEnabled': biometricEnabled,
    };
  }
}

class LifeNestAuthSession {
  const LifeNestAuthSession({
    required this.accessToken,
    required this.refreshToken,
    required this.user,
    required this.session,
    this.trustedDevice,
    this.nextActions = const <String>[],
  });

  final String accessToken;
  final String refreshToken;
  final LifeNestAuthUser user;
  final LifeNestRefreshSession session;
  final LifeNestTrustedDeviceSnapshot? trustedDevice;
  final List<String> nextActions;

  factory LifeNestAuthSession.fromJson(Map<String, Object?> json) {
    return LifeNestAuthSession(
      accessToken: ApiJson.stringValue(json['accessToken']),
      refreshToken: ApiJson.stringValue(json['refreshToken']),
      user: LifeNestAuthUser.fromJson(ApiJson.map(json['user'])),
      session: LifeNestRefreshSession.fromJson(ApiJson.map(json['session'])),
      trustedDevice: ApiJson.optionalMap(json['trustedDevice']) == null
          ? null
          : LifeNestTrustedDeviceSnapshot.fromJson(
              ApiJson.map(json['trustedDevice']),
            ),
      nextActions: ApiJson.stringList(json['nextActions']),
    );
  }

  Map<String, Object?> toJson() {
    return {
      'accessToken': accessToken,
      'refreshToken': refreshToken,
      'user': user.toJson(),
      'session': session.toJson(),
      if (trustedDevice != null) 'trustedDevice': trustedDevice!.toJson(),
      'nextActions': nextActions,
    };
  }
}

class LifeNestAuthUser {
  const LifeNestAuthUser({
    required this.id,
    required this.email,
    required this.fullName,
    required this.role,
    required this.verified,
    required this.trustState,
    required this.continuityScore,
    this.phoneNumber,
    this.verificationStatus,
  });

  final String id;
  final String email;
  final String? phoneNumber;
  final String fullName;
  final String role;
  final bool verified;
  final String trustState;
  final int continuityScore;
  final String? verificationStatus;

  factory LifeNestAuthUser.fromJson(Map<String, Object?> json) {
    return LifeNestAuthUser(
      id: ApiJson.stringValue(json['id']),
      email: ApiJson.stringValue(json['email']),
      phoneNumber: ApiJson.optionalString(json['phoneNumber']),
      fullName: ApiJson.stringValue(json['fullName']),
      role: ApiJson.stringValue(json['role'], 'user'),
      verified: ApiJson.boolValue(json['verified']),
      trustState: ApiJson.stringValue(json['trustState'], 'continuity_active'),
      continuityScore: ApiJson.intValue(json['continuityScore']),
      verificationStatus: ApiJson.optionalString(json['verificationStatus']),
    );
  }

  Map<String, Object?> toJson() {
    return {
      'id': id,
      'email': email,
      if (phoneNumber != null) 'phoneNumber': phoneNumber,
      'fullName': fullName,
      'role': role,
      'verified': verified,
      'trustState': trustState,
      'continuityScore': continuityScore,
      if (verificationStatus != null) 'verificationStatus': verificationStatus,
    };
  }
}

class LifeNestRefreshSession {
  const LifeNestRefreshSession({
    required this.id,
    required this.userId,
    required this.expiresAt,
    required this.active,
    this.deviceId,
    this.trusted = false,
    this.biometricEnabled = false,
    this.suspiciousScore = 0,
    this.pinVerifiedAt,
  });

  final String id;
  final String userId;
  final String? deviceId;
  final String expiresAt;
  final bool active;
  final bool trusted;
  final bool biometricEnabled;
  final int suspiciousScore;
  final String? pinVerifiedAt;

  factory LifeNestRefreshSession.fromJson(Map<String, Object?> json) {
    return LifeNestRefreshSession(
      id: ApiJson.stringValue(json['id']),
      userId: ApiJson.stringValue(json['userId']),
      deviceId: ApiJson.optionalString(json['deviceId']),
      expiresAt: ApiJson.stringValue(json['expiresAt']),
      active: ApiJson.boolValue(json['active']),
      trusted: ApiJson.boolValue(json['trusted']),
      biometricEnabled: ApiJson.boolValue(json['biometricEnabled']),
      suspiciousScore: ApiJson.intValue(json['suspiciousScore']),
      pinVerifiedAt: ApiJson.optionalString(json['pinVerifiedAt']),
    );
  }

  Map<String, Object?> toJson() {
    return {
      'id': id,
      'userId': userId,
      if (deviceId != null) 'deviceId': deviceId,
      'expiresAt': expiresAt,
      'active': active,
      'trusted': trusted,
      'biometricEnabled': biometricEnabled,
      'suspiciousScore': suspiciousScore,
      if (pinVerifiedAt != null) 'pinVerifiedAt': pinVerifiedAt,
    };
  }
}

class LifeNestTrustedDeviceSnapshot {
  const LifeNestTrustedDeviceSnapshot({
    required this.deviceId,
    required this.installId,
    required this.trusted,
    required this.biometricEnabled,
    required this.trustState,
    required this.suspiciousScore,
  });

  final String deviceId;
  final String installId;
  final bool trusted;
  final bool biometricEnabled;
  final String trustState;
  final int suspiciousScore;

  factory LifeNestTrustedDeviceSnapshot.fromJson(Map<String, Object?> json) {
    return LifeNestTrustedDeviceSnapshot(
      deviceId: ApiJson.stringValue(json['deviceId']),
      installId: ApiJson.stringValue(json['installId']),
      trusted: ApiJson.boolValue(json['trusted']),
      biometricEnabled: ApiJson.boolValue(json['biometricEnabled']),
      trustState: ApiJson.stringValue(json['trustState'], 'new_device'),
      suspiciousScore: ApiJson.intValue(json['suspiciousScore']),
    );
  }

  Map<String, Object?> toJson() {
    return {
      'deviceId': deviceId,
      'installId': installId,
      'trusted': trusted,
      'biometricEnabled': biometricEnabled,
      'trustState': trustState,
      'suspiciousScore': suspiciousScore,
    };
  }
}

class LifeNestRecoveryChallenge {
  const LifeNestRecoveryChallenge({
    required this.email,
    required this.expiresAt,
    required this.questions,
  });

  final String email;
  final String expiresAt;
  final List<LifeNestRecoveryQuestionPrompt> questions;

  factory LifeNestRecoveryChallenge.fromJson(Map<String, Object?> json) {
    return LifeNestRecoveryChallenge(
      email: ApiJson.stringValue(json['email']),
      expiresAt: ApiJson.stringValue(json['expiresAt']),
      questions: ApiJson.mapList(
        json['questions'],
      ).map(LifeNestRecoveryQuestionPrompt.fromJson).toList(growable: false),
    );
  }
}

class LifeNestRecoveryQuestionPrompt {
  const LifeNestRecoveryQuestionPrompt({
    required this.id,
    required this.question,
  });

  final String id;
  final String question;

  factory LifeNestRecoveryQuestionPrompt.fromJson(Map<String, Object?> json) {
    return LifeNestRecoveryQuestionPrompt(
      id: ApiJson.stringValue(json['id']),
      question: ApiJson.stringValue(json['question']),
    );
  }
}

class LifeNestPinVerification {
  const LifeNestPinVerification({
    required this.verified,
    required this.purpose,
    required this.pinFreshUntil,
  });

  final bool verified;
  final String purpose;
  final String pinFreshUntil;

  factory LifeNestPinVerification.fromJson(Map<String, Object?> json) {
    return LifeNestPinVerification(
      verified: ApiJson.boolValue(json['verified']),
      purpose: ApiJson.stringValue(json['purpose']),
      pinFreshUntil: ApiJson.stringValue(json['pinFreshUntil']),
    );
  }
}

class LifeNestOtpChallenge {
  const LifeNestOtpChallenge({
    required this.email,
    required this.purpose,
    required this.expiresAt,
    required this.optional,
  });

  final String email;
  final String purpose;
  final String expiresAt;
  final bool optional;

  factory LifeNestOtpChallenge.fromJson(Map<String, Object?> json) {
    return LifeNestOtpChallenge(
      email: ApiJson.stringValue(json['email']),
      purpose: ApiJson.stringValue(json['purpose']),
      expiresAt: ApiJson.stringValue(json['expiresAt']),
      optional: ApiJson.boolValue(json['optional']),
    );
  }
}

class LifeNestOtpVerification {
  const LifeNestOtpVerification({
    required this.verified,
    required this.email,
    required this.purpose,
  });

  final bool verified;
  final String email;
  final String purpose;

  factory LifeNestOtpVerification.fromJson(Map<String, Object?> json) {
    return LifeNestOtpVerification(
      verified: ApiJson.boolValue(json['verified']),
      email: ApiJson.stringValue(json['email']),
      purpose: ApiJson.stringValue(json['purpose']),
    );
  }
}

class LifeNestDeviceSession {
  const LifeNestDeviceSession({
    required this.id,
    required this.active,
    this.deviceId,
    this.createdAt = '',
    this.revokedAt,
  });

  final String id;
  final bool active;
  final String? deviceId;
  final String createdAt;
  final String? revokedAt;

  factory LifeNestDeviceSession.fromJson(Map<String, Object?> json) {
    return LifeNestDeviceSession(
      id: ApiJson.stringValue(json['id']),
      active: ApiJson.boolValue(json['active']),
      deviceId: ApiJson.optionalString(json['deviceId']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      revokedAt: ApiJson.optionalString(json['revokedAt']),
    );
  }
}

class LifeNestTrustedDevice {
  const LifeNestTrustedDevice({
    required this.id,
    required this.installId,
    required this.trusted,
    required this.biometricEnabled,
    required this.trustState,
    required this.lastSeenAt,
    this.deviceId,
    this.os,
    this.appVersion,
    this.ipRegion,
    this.revokedAt,
    this.suspiciousFlags = const <String>[],
  });

  final String id;
  final String installId;
  final String? deviceId;
  final String? os;
  final String? appVersion;
  final String? ipRegion;
  final bool trusted;
  final bool biometricEnabled;
  final String trustState;
  final List<String> suspiciousFlags;
  final String lastSeenAt;
  final String? revokedAt;

  factory LifeNestTrustedDevice.fromJson(Map<String, Object?> json) {
    return LifeNestTrustedDevice(
      id: ApiJson.stringValue(json['id']),
      installId: ApiJson.stringValue(json['installId']),
      deviceId: ApiJson.optionalString(json['deviceId']),
      os: ApiJson.optionalString(json['os']),
      appVersion: ApiJson.optionalString(json['appVersion']),
      ipRegion: ApiJson.optionalString(json['ipRegion']),
      trusted: ApiJson.boolValue(json['trusted']),
      biometricEnabled: ApiJson.boolValue(json['biometricEnabled']),
      trustState: ApiJson.stringValue(json['trustState'], 'new_device'),
      suspiciousFlags: ApiJson.stringList(json['suspiciousFlags']),
      lastSeenAt: ApiJson.stringValue(json['lastSeenAt']),
      revokedAt: ApiJson.optionalString(json['revokedAt']),
    );
  }
}
