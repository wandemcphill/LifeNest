class LifeNestApiRoutes {
  static const livekit = '/livekit';
  static const ai = '/ai';
  static const audit = '/audit';
  static const auth = '/auth';
  static const security = '/security';
  static const healthVault = '/health-vault';
  static const users = '/users';
  static const feed = '/feed';
  static const discovery = '/discovery';
  static const community = '/community';
  static const rooms = '/rooms';
  static const supportGroups = '/support-groups';
  static const replays = '/replays';
  static const wallets = '/wallets';
  static const payments = '/payments';
  static const protectedTransactions = '/protected-transactions';
  static const visitSafety = '/visit-safety';
  static const consultations = '/consultations';
  static const subscriptions = '/subscriptions';
  static const creatorEconomy = '/creator-economy';
  static const tipping = '/tipping';
  static const medical = '/medical';
  static const storefronts = '/storefronts';
  static const search = '/search';
  static const storage = '/storage';
  static const recommendations = '/recommendations';
  static const nestReel = '/nestreel';
  static const nestPulse = '/nestpulse';
  static const moderation = '/moderation';
  static const creatorContent = '/creator-content';
  static const hospitals = '/hospitals';
  static const analytics = '/analytics';
  static const verification = '/verification';
  static const awareness = '/awareness';
  static const notifications = '/notifications';
  static const featureFlags = '/feature-flags';

  static const all = <String>[
    livekit,
    ai,
    audit,
    auth,
    security,
    healthVault,
    users,
    feed,
    discovery,
    community,
    rooms,
    supportGroups,
    replays,
    wallets,
    payments,
    protectedTransactions,
    visitSafety,
    consultations,
    subscriptions,
    creatorEconomy,
    tipping,
    medical,
    storefronts,
    search,
    storage,
    recommendations,
    nestReel,
    nestPulse,
    moderation,
    creatorContent,
    hospitals,
    analytics,
    verification,
    awareness,
    notifications,
    featureFlags,
  ];

  const LifeNestApiRoutes._();
}

class LifeNestDistrictCodes {
  static const vively = 'vively';
  static const thriveMen = 'thrivemen';
  static const nextGen = 'nextgen';
  static const medSphere = 'medsphere';
  static const herbalNest = 'herbalnest';
  static const fitCircle = 'fitcircle';

  static const all = <String>[
    vively,
    thriveMen,
    nextGen,
    medSphere,
    herbalNest,
    fitCircle,
  ];

  const LifeNestDistrictCodes._();
}

class LifeNestApiEndpoints {
  const LifeNestApiEndpoints._();

  static const featureFlags = LifeNestApiRoutes.featureFlags;

  static const livekitToken = '${LifeNestApiRoutes.livekit}/token';
  static const aiMedicineRecognition =
      '${LifeNestApiRoutes.ai}/medicine-recognition';
  static const aiModerationConversation =
      '${LifeNestApiRoutes.ai}/moderation/conversation';
  static const aiTriageDanger = '${LifeNestApiRoutes.ai}/triage/danger';
  static const aiMedicalOutputReview =
      '${LifeNestApiRoutes.ai}/medical-output/review';
  static const aiReportInterpretations =
      '${LifeNestApiRoutes.ai}/report-interpretations';

  static String aiReportInterpretation(String interpretationId) {
    return '$aiReportInterpretations/${_segment(interpretationId)}';
  }

  static const auditList = LifeNestApiRoutes.audit;

  static String auditActor(String actorId) {
    return '${LifeNestApiRoutes.audit}/actors/${_segment(actorId)}';
  }

  static const authRegister = '${LifeNestApiRoutes.auth}/register';
  static const authLogin = '${LifeNestApiRoutes.auth}/login';
  static const authRefresh = '${LifeNestApiRoutes.auth}/refresh';
  static const authLogout = '${LifeNestApiRoutes.auth}/logout';
  static const authOtpRequest = '${LifeNestApiRoutes.auth}/otp/request';
  static const authOtpVerify = '${LifeNestApiRoutes.auth}/otp/verify';
  static const authRecoveryStart = '${LifeNestApiRoutes.auth}/recovery/start';
  static const authRecoveryComplete =
      '${LifeNestApiRoutes.auth}/recovery/complete';
  static const authPinVerify = '${LifeNestApiRoutes.auth}/pin/verify';
  static const authBiometricPreference =
      '${LifeNestApiRoutes.auth}/devices/biometric';
  static const authTrustedDevices = '${LifeNestApiRoutes.auth}/trusted-devices';
  static const authRecoveryCredentials =
      '${LifeNestApiRoutes.auth}/recovery-credentials';

  static String authUserSessions(String userId) {
    return '${LifeNestApiRoutes.auth}/users/${_segment(userId)}/sessions';
  }

  static String authRevokeUserSessions(String userId) {
    return '${authUserSessions(userId)}/revoke';
  }

  static String authRevokeTrustedDevice(String trustedDeviceId) {
    return '$authTrustedDevices/${_segment(trustedDeviceId)}/revoke';
  }

  static const securitySignals = '${LifeNestApiRoutes.security}/signals';
  static const securityRateLimits = '${LifeNestApiRoutes.security}/rate-limits';

  static String securitySignal(String subjectId) {
    return '$securitySignals/${_segment(subjectId)}';
  }

  static const healthVaultPolicy = '${LifeNestApiRoutes.healthVault}/policy';
  static const healthVaultSnapshot = LifeNestApiRoutes.healthVault;
  static const healthVaultSavedReels =
      '${LifeNestApiRoutes.healthVault}/saved-reels';
  static const healthVaultAiExplanations =
      '${LifeNestApiRoutes.healthVault}/ai-explanations';
  static const healthVaultReports = '${LifeNestApiRoutes.healthVault}/reports';
  static const healthVaultMilestones =
      '${LifeNestApiRoutes.healthVault}/milestones';

  static String healthVaultSavedReel(String id) {
    return '$healthVaultSavedReels/${_segment(id)}';
  }

  static String user(String userId) {
    return '${LifeNestApiRoutes.users}/${_segment(userId)}';
  }

  static String userOnboarding(String userId) {
    return '${user(userId)}/onboarding';
  }

  static String userDistrict(String userId, String district) {
    return '${user(userId)}/districts/${_segment(district)}';
  }

  static String userDistrictInterests(String userId, String district) {
    return '${userDistrict(userId, district)}/interests';
  }

  static String userCreatorRoomRentals(String userId) {
    return '${user(userId)}/creator-room-rentals';
  }

  static const feedHome = LifeNestApiRoutes.feed;
  static const feedDistricts = '${LifeNestApiRoutes.feed}/districts';
  static const discoveryHome = LifeNestApiRoutes.discovery;
  static const discoveryMarketplace =
      '${LifeNestApiRoutes.discovery}/marketplace';

  static String discoveryTopic(String topicId) {
    return '${LifeNestApiRoutes.discovery}/topics/${_segment(topicId)}';
  }
  static const communitySupportThreads =
      '${LifeNestApiRoutes.community}/support-threads';

  static String room(String roomId) {
    return '${LifeNestApiRoutes.rooms}/${_segment(roomId)}';
  }

  static String roomJoin(String roomId) {
    return '${room(roomId)}/join';
  }

  static String roomLeave(String roomId) {
    return '${room(roomId)}/leave';
  }

  static String roomParticipantLeave(String roomId) {
    return '${room(roomId)}/participants/leave';
  }

  static String roomThreads(String roomId) {
    return '${room(roomId)}/threads';
  }

  static String roomRaiseHand(String roomId) {
    return '${room(roomId)}/raise-hand';
  }

  static String roomAudioRequests(String roomId) {
    return '${room(roomId)}/audio-requests';
  }

  static String roomStageRequests(String roomId) {
    return '${room(roomId)}/stage-requests';
  }

  static String roomStageRequestReview(String roomId, String requestId) {
    return '${roomStageRequests(roomId)}/${_segment(requestId)}/review';
  }

  static String roomRequestCancel(String roomId, String requestId) {
    return '${room(roomId)}/requests/${_segment(requestId)}/cancel';
  }

  static String roomStageRequestCancel(String roomId, String requestId) {
    return '${roomStageRequests(roomId)}/${_segment(requestId)}/cancel';
  }

  static String roomAudioRequestCancel(String roomId, String requestId) {
    return '${roomAudioRequests(roomId)}/${_segment(requestId)}/cancel';
  }

  static String roomRequestsExpire(String roomId) {
    return '${room(roomId)}/requests/expire';
  }

  static String roomStageRequestsExpire(String roomId) {
    return '${roomStageRequests(roomId)}/expire';
  }

  static String roomAudioRequestsExpire(String roomId) {
    return '${roomAudioRequests(roomId)}/expire';
  }

  static String roomReactionBurst(String roomId) {
    return '${room(roomId)}/reactions/burst';
  }

  static String roomMediaToken(String roomId) {
    return '${room(roomId)}/media-token';
  }

  static String roomRecordingStart(String roomId) {
    return '${room(roomId)}/recordings/start';
  }

  static String roomRecordingStop(String roomId) {
    return '${room(roomId)}/recordings/stop';
  }

  static String roomReplays(String roomId) {
    return '${room(roomId)}/replays';
  }

  static String roomReplay(String roomId, String replayId) {
    return '${roomReplays(roomId)}/${_segment(replayId)}';
  }

  static String roomReplayProcess(String roomId, String replayId) {
    return '${roomReplay(roomId, replayId)}/process';
  }

  static String roomReplayArchive(String roomId, String replayId) {
    return '${roomReplay(roomId, replayId)}/archive';
  }

  static String supportGroup(String groupId) {
    return '${LifeNestApiRoutes.supportGroups}/${_segment(groupId)}';
  }

  static String supportGroupJoin(String groupId) {
    return '${supportGroup(groupId)}/join';
  }

  static String supportGroupLeave(String groupId) {
    return '${supportGroup(groupId)}/leave';
  }

  static String supportGroupThreads(String groupId) {
    return '${supportGroup(groupId)}/threads';
  }

  static String supportGroupAnonymousMessages(String groupId) {
    return '${supportGroup(groupId)}/anonymous-messages';
  }

  static String replay(String replayId) {
    return '${LifeNestApiRoutes.replays}/${_segment(replayId)}';
  }

  static String replayProcess(String replayId) {
    return '${replay(replayId)}/process';
  }

  static String replayArchive(String replayId) {
    return '${replay(replayId)}/archive';
  }

  static String replayWorkerProcess(String replayId) {
    return '${replay(replayId)}/worker-process';
  }

  static const replayJobs = '${LifeNestApiRoutes.replays}/jobs';

  static const paymentIntents = '${LifeNestApiRoutes.payments}/intents';
  static const paymentProviderStatus =
      '${LifeNestApiRoutes.payments}/providers/status';
  static const paymentTransactions =
      '${LifeNestApiRoutes.payments}/transactions';
  static const paymentWebhookReceipts =
      '${LifeNestApiRoutes.payments}/webhook-receipts';
  static const paymentWebhookReceiptSummary =
      '${LifeNestApiRoutes.payments}/webhook-receipts/summary';
  static const paymentReconciliationReports =
      '${LifeNestApiRoutes.payments}/reconciliation-reports';
  static const paymentSplitPreview =
      '${LifeNestApiRoutes.payments}/split-preview';
  static const paymentPayoutsExecute =
      '${LifeNestApiRoutes.payments}/payouts/execute';

  static const coinPackages = '/coins/packages';
  static const coinBalance = '/coins/balance';
  static const coinPurchases = '/coins/purchases';
  static const coinConversions = '/coins/conversions';
  static const coinConversionQuote = '/coins/conversions/quote';
  static const coinTips = '/coins/tips';

  static const livestreamBoosts = '/livestream-boosts';
  static const tippingAppreciationsEndpoint = '/tipping/appreciations';

  static const adminEconomy = '/admin/economy';
  static const adminTreasury = '/admin/treasury';
  static const analyticsEconomyCreator = '/analytics/economy/creator';
  static const analyticsEconomyPlatform = '/analytics/economy/platform';

  static String roomStageRaiseHand(String roomId) {
    return '${room(roomId)}/stage/raise-hand';
  }

  static String roomStageQueue(String roomId) {
    return '${room(roomId)}/stage/requests';
  }

  static String roomStageApprove(String roomId, String requestId) {
    return '${room(roomId)}/stage/requests/${_segment(requestId)}/approve';
  }

  static String roomStageDecline(String roomId, String requestId) {
    return '${room(roomId)}/stage/requests/${_segment(requestId)}/decline';
  }

  static String roomStagePromote(String roomId) {
    return '${room(roomId)}/stage/promote';
  }

  static String roomStageDemote(String roomId) {
    return '${room(roomId)}/stage/demote';
  }

  static String roomStageAudienceOnly(String roomId) {
    return '${room(roomId)}/stage/audience-only';
  }

  static String roomStagePrivateConversationStart(String roomId) {
    return '${room(roomId)}/stage/private-conversation/start';
  }

  static String roomStagePrivateConversationEnd(String roomId) {
    return '${room(roomId)}/stage/private-conversation/end';
  }

  static String roomModerationState(String roomId) {
    return '${room(roomId)}/moderation';
  }

  static String roomModerationAction(String roomId, String action) {
    return '${room(roomId)}/moderation/${_segment(action)}';
  }

  static String roomAccessPurchaseEndpoint(String roomId) {
    return '${room(roomId)}/access/purchase';
  }

  static String roomAccessTypesEndpoint(String roomId) {
    return '${room(roomId)}/access/types';
  }

  static const protectedTransactionQuote =
      '${LifeNestApiRoutes.protectedTransactions}/quote';
  static const protectedTransactionCheckout =
      '${LifeNestApiRoutes.protectedTransactions}/checkout';
  static const protectedTransactions = LifeNestApiRoutes.protectedTransactions;
  static const protectedTransactionFeeTiers =
      '${LifeNestApiRoutes.protectedTransactions}/fee-tiers';
  static const protectedTransactionPolicies =
      '${LifeNestApiRoutes.protectedTransactions}/policies';
  static const protectedTransactionTrustSignals =
      '${LifeNestApiRoutes.protectedTransactions}/trust-signals';

  static String protectedTransaction(String id) {
    return '${LifeNestApiRoutes.protectedTransactions}/${_segment(id)}';
  }

  static String protectedTransactionReleaseChallenges(String id) {
    return '${protectedTransaction(id)}/release-challenges';
  }

  static String protectedTransactionRelease(String id) {
    return '${protectedTransaction(id)}/release';
  }

  static String protectedTransactionDisputes(String id) {
    return '${protectedTransaction(id)}/disputes';
  }

  static String protectedTransactionDisputeEvidence(String disputeId) {
    return '${LifeNestApiRoutes.protectedTransactions}/disputes/${_segment(disputeId)}/evidence';
  }

  static const visitSafetySessions =
      '${LifeNestApiRoutes.visitSafety}/sessions';
  static const visitSafetyLogs = '${LifeNestApiRoutes.visitSafety}/logs';
  static const visitSafetyNoCheckoutRun =
      '${LifeNestApiRoutes.visitSafety}/no-checkout/run';

  static String visitSafetySession(String id) {
    return '$visitSafetySessions/${_segment(id)}';
  }

  static String visitSafetySessionLogs(String id) {
    return '${visitSafetySession(id)}/logs';
  }

  static String visitSafetyCheckIn(String id) {
    return '${visitSafetySession(id)}/check-in';
  }

  static String visitSafetyGps(String id) {
    return '${visitSafetySession(id)}/gps';
  }

  static String visitSafetyCheckOut(String id) {
    return '${visitSafetySession(id)}/check-out';
  }

  static String paymentTransaction(String reference) {
    return '${LifeNestApiRoutes.payments}/${_segment(reference)}';
  }

  static String paymentWebhook(String provider) {
    return '${LifeNestApiRoutes.payments}/webhooks/${_segment(provider)}';
  }

  static String paymentWebhookReceiptIdempotency(
    String provider,
    String eventId,
  ) {
    return '$paymentWebhookReceipts/idempotency/${_segment(provider)}/${_segment(eventId)}';
  }

  static String paymentReconciliationReport(String reportId) {
    return '$paymentReconciliationReports/${_segment(reportId)}';
  }

  static const consultations = LifeNestApiRoutes.consultations;
  static const consultationAvailability =
      '${LifeNestApiRoutes.consultations}/availability';
  static const consultationAvailabilityCheck =
      '${LifeNestApiRoutes.consultations}/availability/check';
  static const consultationHolds = '${LifeNestApiRoutes.consultations}/holds';
  static const consultationTriageSpecialist =
      '${LifeNestApiRoutes.consultations}/triage/specialist';

  static String consultation(String id) {
    return '${LifeNestApiRoutes.consultations}/${_segment(id)}';
  }

  static String consultationAction(String id, String action) {
    return '${consultation(id)}/${_segment(action)}';
  }

  static String consultationHoldRelease(String holdId) {
    return '$consultationHolds/${_segment(holdId)}/release';
  }

  static String consultationPrescriptions(String id) {
    return '${consultation(id)}/prescriptions';
  }

  static String consultationPrescriptionCancel(String prescriptionId) {
    return '${LifeNestApiRoutes.consultations}/prescriptions/${_segment(prescriptionId)}/cancel';
  }

  static String consultationPrescriptionSendToPharmacy(String prescriptionId) {
    return '${LifeNestApiRoutes.consultations}/prescriptions/${_segment(prescriptionId)}/send-to-pharmacy';
  }

  static String consultationPrescriptionRequestRevision(String prescriptionId) {
    return '${LifeNestApiRoutes.consultations}/prescriptions/${_segment(prescriptionId)}/request-revision';
  }

  static String consultationPatientExportRequests(String patientId) {
    return '${LifeNestApiRoutes.consultations}/patients/${_segment(patientId)}/export-requests';
  }

  static String consultationPatientDeletionRequests(String patientId) {
    return '${LifeNestApiRoutes.consultations}/patients/${_segment(patientId)}/deletion-requests';
  }

  static String consultationPatientGovernanceRequests(String patientId) {
    return '${LifeNestApiRoutes.consultations}/patients/${_segment(patientId)}/governance-requests';
  }

  static String consultationTests(String id) {
    return '${consultation(id)}/tests';
  }

  static String consultationTestStatus(String orderId) {
    return '${LifeNestApiRoutes.consultations}/tests/${_segment(orderId)}/status';
  }

  static const analyticsEvents = '${LifeNestApiRoutes.analytics}/events';
  static const analyticsEventsBatch =
      '${LifeNestApiRoutes.analytics}/events/batch';
  static const analyticsPipeline = '${LifeNestApiRoutes.analytics}/pipeline';
  static const analyticsReport = '${LifeNestApiRoutes.analytics}/report';
  static const analyticsActiveRooms =
      '${LifeNestApiRoutes.analytics}/active/rooms';
  static const analyticsActiveReplays =
      '${LifeNestApiRoutes.analytics}/active/replays';
  static const analyticsRetention = '${LifeNestApiRoutes.analytics}/retention';
  static const analyticsRecommendationInputs =
      '${LifeNestApiRoutes.analytics}/recommendation-inputs';

  static String analyticsCreator(String creatorId) {
    return '${LifeNestApiRoutes.analytics}/creators/${_segment(creatorId)}';
  }

  static String analyticsRoom(String roomId) {
    return '${LifeNestApiRoutes.analytics}/rooms/${_segment(roomId)}';
  }

  static const recommendationDistricts =
      '${LifeNestApiRoutes.recommendations}/districts';
  static const recommendationFeed = '${LifeNestApiRoutes.recommendations}/feed';
  static const recommendationActive =
      '${LifeNestApiRoutes.recommendations}/active';
  static const recommendationReplays =
      '${LifeNestApiRoutes.recommendations}/replays';
  static const recommendationRooms =
      '${LifeNestApiRoutes.recommendations}/rooms';

  static String recommendationDistrictFeed(String district) {
    return '$recommendationDistricts/${_segment(district)}/feed';
  }

  static String recommendationDistrictActive(String district) {
    return '$recommendationDistricts/${_segment(district)}/active';
  }

  static String recommendationDistrictReplays(String district) {
    return '$recommendationDistricts/${_segment(district)}/replays';
  }

  static String recommendationDistrictRooms(String district) {
    return '$recommendationDistricts/${_segment(district)}/rooms';
  }

  static const nestReelPolicy = '${LifeNestApiRoutes.nestReel}/policy';
  static const nestReelFeed = '${LifeNestApiRoutes.nestReel}/feed';

  static String nestReelEdges(String reelId) {
    return '${LifeNestApiRoutes.nestReel}/reels/${_segment(reelId)}/edges';
  }

  static String nestReelActions(String reelId) {
    return '${LifeNestApiRoutes.nestReel}/reels/${_segment(reelId)}/actions';
  }

  static const nestPulsePolicy = '${LifeNestApiRoutes.nestPulse}/policy';
  static const nestPulseActions = '${LifeNestApiRoutes.nestPulse}/actions';

  static String nestPulseAction(String actionId) {
    return '$nestPulseActions/${_segment(actionId)}';
  }

  static String nestPulseAccountBalance(String accountId) {
    return '${LifeNestApiRoutes.nestPulse}/accounts/${_segment(accountId)}/balance';
  }

  static String nestPulseAccountLedger(String accountId) {
    return '${LifeNestApiRoutes.nestPulse}/accounts/${_segment(accountId)}/ledger';
  }

  static String nestPulseAccountCredits(String accountId) {
    return '${LifeNestApiRoutes.nestPulse}/accounts/${_segment(accountId)}/credits';
  }

  static String nestPulseReelVisibility(String reelId) {
    return '${LifeNestApiRoutes.nestPulse}/reels/${_segment(reelId)}/visibility';
  }

  static String nestPulseReelActions(String reelId) {
    return '${LifeNestApiRoutes.nestPulse}/reels/${_segment(reelId)}/actions';
  }

  static const medicalSearchDocuments =
      '${LifeNestApiRoutes.medical}/search-documents';
  static const medicalIndexSearchDocuments =
      '${LifeNestApiRoutes.medical}/search-documents/index';
  static const medicalSearchApprovedDocuments =
      '${LifeNestApiRoutes.medical}/search-documents/search';
  static const medicalProviderTaxonomy =
      '${LifeNestApiRoutes.medical}/provider-taxonomy';
  static const medicalHospitals = '${LifeNestApiRoutes.medical}/hospitals';
  static const medicalHospitalServices =
      '${LifeNestApiRoutes.medical}/hospitals/services';
  static const medicalLaboratories =
      '${LifeNestApiRoutes.medical}/laboratories';
  static const medicalLaboratoryTests =
      '${LifeNestApiRoutes.medical}/laboratories/tests';
  static const medicalPharmacyVerifications =
      '${LifeNestApiRoutes.medical}/pharmacies/verifications';
  static const medicalProfessionals =
      '${LifeNestApiRoutes.medical}/professionals';

  static String medicalHospital(String id) {
    return '$medicalHospitals/${_segment(id)}';
  }

  static String medicalHospitalAction(String id, String action) {
    return '${medicalHospital(id)}/${_segment(action)}';
  }

  static String medicalLaboratory(String id) {
    return '$medicalLaboratories/${_segment(id)}';
  }

  static String medicalLaboratoryAction(String id, String action) {
    return '${medicalLaboratory(id)}/${_segment(action)}';
  }

  static String medicalPharmacyVerification(String id) {
    return '$medicalPharmacyVerifications/${_segment(id)}';
  }

  static String medicalPharmacyVerificationAction(String id, String action) {
    return '${medicalPharmacyVerification(id)}/${_segment(action)}';
  }

  static String medicalProfessional(String id) {
    return '$medicalProfessionals/${_segment(id)}';
  }

  static String medicalProfessionalProfile(String id) {
    return '${medicalProfessional(id)}/profile';
  }

  static String medicalProfessionalOnboarding(String role) {
    return '$medicalProfessionals/${_segment(role)}';
  }

  static String medicalProfessionalAction(String id, String action) {
    return '${medicalProfessional(id)}/${_segment(action)}';
  }

  static String medicalProfessionalAvailability(String id) {
    return '${medicalProfessional(id)}/availability';
  }

  static String medicalProfessionalAvailabilityReplace(String id) {
    return '${medicalProfessionalAvailability(id)}/replace';
  }

  static String medicalProfessionalAvailabilityRemove(
    String id,
    String windowId,
  ) {
    return '${medicalProfessionalAvailability(id)}/${_segment(windowId)}/remove';
  }

  static String medicalProfessionalAvailabilitySlots(String id) {
    return '${medicalProfessionalAvailability(id)}/slots';
  }

  static const storefrontTippingRules =
      '${LifeNestApiRoutes.storefronts}/rules/tipping';

  static String storefront(String id) {
    return '${LifeNestApiRoutes.storefronts}/${_segment(id)}';
  }

  static String storefrontProducts(String id) {
    return '${storefront(id)}/products';
  }

  static String storefrontProductApproval(String id, String productId) {
    return '${storefrontProducts(id)}/${_segment(productId)}/approval';
  }

  static String storefrontProductInventory(String id, String productId) {
    return '${storefrontProducts(id)}/${_segment(productId)}/inventory';
  }

  static String storefrontInventory(String id) {
    return '${storefront(id)}/inventory';
  }

  static String storefrontFollowers(String id) {
    return '${storefront(id)}/followers';
  }

  static String storefrontFollower(String id, String userId) {
    return '${storefrontFollowers(id)}/${_segment(userId)}';
  }

  static String storefrontRatings(String id) {
    return '${storefront(id)}/ratings';
  }

  static String storefrontProductRatings(String id, String productId) {
    return '${storefrontProducts(id)}/${_segment(productId)}/ratings';
  }

  static String storefrontOwnerRatings(String id) {
    return '${storefront(id)}/owner-ratings';
  }

  static String storefrontCart(String id) {
    return '${storefront(id)}/cart';
  }

  static String storefrontCartItems(String id) {
    return '${storefrontCart(id)}/items';
  }

  static String storefrontCartItem(String id, String productId) {
    return '${storefrontCartItems(id)}/${_segment(productId)}';
  }

  static String storefrontCheckout(String id) {
    return '${storefrontCart(id)}/checkout';
  }

  static String storefrontOrders(String id) {
    return '${storefront(id)}/orders';
  }

  static String storefrontOrder(String orderId) {
    return '${LifeNestApiRoutes.storefronts}/orders/${_segment(orderId)}';
  }

  static String storefrontOrderStatus(String orderId) {
    return '${LifeNestApiRoutes.storefronts}/orders/${_segment(orderId)}/status';
  }

  static String storefrontProduct(String productId) {
    return '${LifeNestApiRoutes.storefronts}/products/${_segment(productId)}';
  }

  static String storefrontOrderLogistics(String orderId) {
    return '${LifeNestApiRoutes.storefronts}/orders/${_segment(orderId)}/logistics';
  }

  static const searchRanked = '${LifeNestApiRoutes.search}/ranked';
  static const searchIndex = '${LifeNestApiRoutes.search}/index';
  static const searchEntities = '${LifeNestApiRoutes.search}/entities';
  static const searchIndexingPolicy =
      '${LifeNestApiRoutes.search}/indexing-policy';
  static const storageUploadUrl = '${LifeNestApiRoutes.storage}/upload-url';
  static const storageComplete = '${LifeNestApiRoutes.storage}/complete';
  static const storageDownloadUrl = '${LifeNestApiRoutes.storage}/download-url';

  static const verificationTransitions =
      '${LifeNestApiRoutes.verification}/transitions';
  static const verificationProfessionalLicense =
      '${LifeNestApiRoutes.verification}/professionals/license';
  static const verificationHospitalRegistration =
      '${LifeNestApiRoutes.verification}/hospitals/registration';
  static const verificationRequests =
      '${LifeNestApiRoutes.verification}/requests';
  static const verificationMine =
      '${LifeNestApiRoutes.verification}/requests/mine';
  static const verificationCredentialUploadIntents =
      '${LifeNestApiRoutes.verification}/credentials/upload-intents';
  static const verificationExpiring =
      '${LifeNestApiRoutes.verification}/expiring';

  static String verificationRecord(String id) {
    return '${LifeNestApiRoutes.verification}/${_segment(id)}';
  }

  static String verificationSubjectTrust(String subjectType, String subjectId) {
    return '${LifeNestApiRoutes.verification}/subjects/${_segment(subjectType)}/${_segment(subjectId)}/trust';
  }

  static String verificationAllowedTransitions(String status) {
    return '$verificationTransitions/${_segment(status)}';
  }

  static String verificationAction(String id, String action) {
    return '${verificationRecord(id)}/${_segment(action)}';
  }

  static String wallet(String accountId) {
    return '${LifeNestApiRoutes.wallets}/${_segment(accountId)}';
  }

  static String walletLedger(String accountId) {
    return '${wallet(accountId)}/ledger';
  }

  static const walletLedgerReconciliation =
      '${LifeNestApiRoutes.wallets}/ledger-reconciliation';

  static String walletCredits(String accountId) {
    return '${wallet(accountId)}/credits';
  }

  static String walletWithdrawals(String accountId) {
    return '${wallet(accountId)}/withdrawals';
  }

  static String walletPayout(String payoutId) {
    return '${LifeNestApiRoutes.wallets}/payouts/${_segment(payoutId)}';
  }

  static String walletPayoutTransitions(String payoutId) {
    return '${walletPayout(payoutId)}/transitions';
  }

  static const subscriptions = LifeNestApiRoutes.subscriptions;
  static const subscriptionAccessCheck =
      '${LifeNestApiRoutes.subscriptions}/access/check';
  static const subscriptionRevenue =
      '${LifeNestApiRoutes.subscriptions}/revenue';

  static String subscriptionCancel(String id) {
    return '${LifeNestApiRoutes.subscriptions}/${_segment(id)}/cancel';
  }

  static const creatorEconomyEvents =
      '${LifeNestApiRoutes.creatorEconomy}/events';
  static const creatorEconomyTips = '${LifeNestApiRoutes.creatorEconomy}/tips';
  static const creatorEconomyRoomRentals =
      '${LifeNestApiRoutes.creatorEconomy}/room-rentals';
  static const creatorEconomyMetrics =
      '${LifeNestApiRoutes.creatorEconomy}/metrics';

  static String creatorEconomyCanHost(String creatorId) {
    return '${LifeNestApiRoutes.creatorEconomy}/creators/${_segment(creatorId)}/can-host';
  }

  static const tippingAppreciations =
      '${LifeNestApiRoutes.tipping}/appreciations';

  static const moderationAnalyze = '${LifeNestApiRoutes.moderation}/analyze';
  static const moderationMedicalMisinformation =
      '${LifeNestApiRoutes.moderation}/medical-misinformation';
  static const moderationHealthcareMarketplace =
      '${LifeNestApiRoutes.moderation}/healthcare-marketplace';
  static const moderationCreatorUploadSubmissions =
      '${LifeNestApiRoutes.moderation}/creator-upload-submissions';
  static const moderationCases = '${LifeNestApiRoutes.moderation}/cases';

  static String moderationCaseStatus(String id) {
    return '$moderationCases/${_segment(id)}/status';
  }

  static String moderationCase(String id) {
    return '$moderationCases/${_segment(id)}';
  }

  static const moderationReports = '${LifeNestApiRoutes.moderation}/reports';

  static const creatorContentItems = LifeNestApiRoutes.creatorContent;

  static String creatorContentItem(String id) {
    return '$creatorContentItems/${_segment(id)}';
  }

  static String creatorContentSchedule(String id) {
    return '${creatorContentItem(id)}/schedule';
  }

  static String creatorContentUnschedule(String id) {
    return '${creatorContentItem(id)}/unschedule';
  }

  static String creatorContentPublish(String id) {
    return '${creatorContentItem(id)}/publish';
  }

  static String creatorContentArchive(String id) {
    return '${creatorContentItem(id)}/archive';
  }

  static const hospitalFacilities = LifeNestApiRoutes.hospitals;

  static String hospitalFacility(String id) {
    return '$hospitalFacilities/${_segment(id)}';
  }

  static const awarenessPolicy = '${LifeNestApiRoutes.awareness}/policy';
  static const awarenessCampaigns = '${LifeNestApiRoutes.awareness}/campaigns';
  static const awarenessImpactSummary =
      '${LifeNestApiRoutes.awareness}/impact/summary';
  static const awarenessBloodSummary =
      '${LifeNestApiRoutes.awareness}/blood/summary';
  static const awarenessBloodRequests =
      '${LifeNestApiRoutes.awareness}/blood/requests';
  static const awarenessDonorPledges =
      '${LifeNestApiRoutes.awareness}/blood/donor-pledges';

  static String awarenessCampaign(String campaignId) {
    return '$awarenessCampaigns/${_segment(campaignId)}';
  }

  static String awarenessCampaignAmplify(String campaignId) {
    return '${awarenessCampaign(campaignId)}/amplify';
  }

  static const notifications = LifeNestApiRoutes.notifications;
  static const notificationLivestreamReminders =
      '${LifeNestApiRoutes.notifications}/livestream-reminders';

  static String notificationUnreadCount(String userId) {
    return '${LifeNestApiRoutes.notifications}/users/${_segment(userId)}/unread-count';
  }

  static String notificationDelivered(String id) {
    return '${LifeNestApiRoutes.notifications}/${_segment(id)}/delivered';
  }

  static String notificationRead(String id) {
    return '${LifeNestApiRoutes.notifications}/${_segment(id)}/read';
  }

  static const notificationReadAll =
      '${LifeNestApiRoutes.notifications}/read-all';

  static String notificationFailed(String id) {
    return '${LifeNestApiRoutes.notifications}/${_segment(id)}/failed';
  }

  static String _segment(String value) {
    return Uri.encodeComponent(value);
  }
}

class LifeNestWebSocketEvents {
  static const roomJoin = 'room:join';
  static const roomLeave = 'room:leave';
  static const roomEvents = 'room-events';
  static const roomEventsSnapshot = 'room.events';
  static const presenceUpdated = 'presence:updated';
  static const chatMessage = 'chat:message';
  static const raiseHand = 'stage:raise-hand';
  static const audioRequest = 'stage:audio-request';
  static const stageRequest = 'stage:request';
  static const stageRequestReview = 'stage:request-review';
  static const stageRequestReviewed = 'stage:request-reviewed';
  static const stageApproved = 'stage:approved';
  static const requestCancel = 'stage:request-cancel';
  static const requestCancelled = 'stage:request-cancelled';
  static const requestExpire = 'stage:request-expire';
  static const requestExpired = 'stage:request-expired';
  static const reactionBurst = 'reaction:burst';
  static const recordingStart = 'recording:start';
  static const recordingStarted = 'recording:started';
  static const recordingStop = 'recording:stop';
  static const recordingStopped = 'recording:stopped';
  static const supportGroupJoin = 'support-group-join';
  static const supportThreadMessage = 'support-thread-message';
  static const anonymousMessageCommand = 'anonymous-message';
  static const anonymousMessage = 'support:anonymous-message';
  static const supportEvents = 'support-events';
  static const supportEventsSnapshot = 'supportGroup.events';
  static const supportThreadUpdated = 'support:thread-updated';
  static const tipReceived = 'tip:received';
  static const moderationAlert = 'moderation:alert';
  static const replayReady = 'replay:ready';
  static const replayJobQueued = 'replay.job.queued';
  static const replayJobProcessing = 'replay.job.processing';
  static const replayJobFailed = 'replay.job.failed';
  static const replayArchived = 'replay.archived';

  static const joinRoomLegacy = 'join-room';
  static const leaveRoomLegacy = 'leave-room';
  static const roomThreadMessageLegacy = 'room-thread-message';
  static const raiseHandLegacy = 'raise-hand';
  static const requestAudioLegacy = 'request-audio';
  static const requestStageLegacy = 'request-stage';
  static const reviewStageRequestLegacy = 'review-stage-request';
  static const requestCancelLegacy = 'request-cancel';
  static const requestExpireLegacy = 'request-expire';
  static const reactionBurstLegacy = 'reaction-burst';
  static const recordingStartLegacy = 'recording-start';
  static const recordingStopLegacy = 'recording-stop';
  static const roomJoinedLegacy = 'room.joined';
  static const roomLeftLegacy = 'room.left';
  static const roomThreadMessageCreatedLegacy = 'room.threadMessage.created';
  static const roomHandRaisedLegacy = 'room.hand.raised';
  static const roomAudioRequestedLegacy = 'room.audio.requested';
  static const roomStageRequestedLegacy = 'room.stage.requested';
  static const roomStageRequestReviewedLegacy = 'room.stage.request.reviewed';
  static const roomReactionBurstLegacy = 'room.reaction.burst';
  static const roomRecordingStartedLegacy = 'room.recording.started';
  static const roomRecordingStoppedLegacy = 'room.recording.stopped';
  static const supportGroupJoinedLegacy = 'supportGroup.joined';
  static const supportThreadMessageCreatedLegacy =
      'supportGroup.threadMessage.created';
  static const replayReadyLegacy = 'replay.ready';

  static const all = <String>{
    roomJoin,
    roomLeave,
    roomEvents,
    roomEventsSnapshot,
    presenceUpdated,
    chatMessage,
    raiseHand,
    audioRequest,
    stageRequest,
    stageRequestReview,
    stageRequestReviewed,
    stageApproved,
    requestCancel,
    requestCancelled,
    requestExpire,
    requestExpired,
    reactionBurst,
    recordingStart,
    recordingStarted,
    recordingStop,
    recordingStopped,
    supportGroupJoin,
    supportThreadMessage,
    anonymousMessageCommand,
    anonymousMessage,
    supportEvents,
    supportEventsSnapshot,
    supportThreadUpdated,
    tipReceived,
    moderationAlert,
    replayReady,
    replayJobQueued,
    replayJobProcessing,
    replayJobFailed,
    replayArchived,
    joinRoomLegacy,
    leaveRoomLegacy,
    roomThreadMessageLegacy,
    raiseHandLegacy,
    requestAudioLegacy,
    requestStageLegacy,
    reviewStageRequestLegacy,
    requestCancelLegacy,
    requestExpireLegacy,
    reactionBurstLegacy,
    recordingStartLegacy,
    recordingStopLegacy,
    roomJoinedLegacy,
    roomLeftLegacy,
    roomThreadMessageCreatedLegacy,
    roomHandRaisedLegacy,
    roomAudioRequestedLegacy,
    roomStageRequestedLegacy,
    roomStageRequestReviewedLegacy,
    roomReactionBurstLegacy,
    roomRecordingStartedLegacy,
    roomRecordingStoppedLegacy,
    supportGroupJoinedLegacy,
    supportThreadMessageCreatedLegacy,
    replayReadyLegacy,
  };

  const LifeNestWebSocketEvents._();
}

class LifeNestRealtimeEnvelope {
  final String event;
  final Map<String, Object?> payload;

  const LifeNestRealtimeEnvelope({
    required this.event,
    this.payload = const <String, Object?>{},
  });

  Map<String, Object?> toJson() {
    return {'event': event, 'payload': payload};
  }

  factory LifeNestRealtimeEnvelope.fromJson(Map<String, Object?> json) {
    final payload = json['payload'];

    return LifeNestRealtimeEnvelope(
      event: json['event']?.toString() ?? json['type']?.toString() ?? '',
      payload: payload is Map
          ? Map<String, Object?>.unmodifiable(
              payload.map((key, value) => MapEntry(key.toString(), value)),
            )
          : const <String, Object?>{},
    );
  }
}
