import type {
  API_ENDPOINTS,
  API_ROUTES,
  AiConfidenceDisclosureDto,
  CREATOR_ACTION_NOTIFICATION_TAGS,
  CreateReportInterpretationDto,
  CreatorActionNotificationTag,
  EnqueueNotificationDto,
  NEST_PULSE_CREATOR_ACTION_NOTIFICATION_TYPE,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_DEFER_POLICIES,
  NOTIFICATION_PRIORITIES,
  NOTIFICATION_SAFETY_OVERRIDE_REASONS,
  NOTIFICATION_STATUSES,
  NOTIFICATION_TAGS,
  NOTIFICATION_TYPES,
  MedicalProviderDiscoveryDisclosureDto,
  MedicalProviderDiscoverySearchResponseDto,
  MedicalSearchResultDto,
  NestPulseActionResultDto,
  NestPulseCreatorActionNotificationPayloadDto,
  NestPulseCreatorActionNotificationResultDto,
  NestPulseCreatorActionNotificationType,
  NotificationChannel,
  NotificationDeferPolicy,
  NotificationDto,
  NotificationPacingDto,
  NotificationPriority,
  NotificationSafetyOverrideReason,
  NotificationStatus,
  NotificationTag,
  NotificationType,
  ProfessionalReviewTriageEscalationDto,
  ProfessionalReviewTriageRequestDto,
  ProfessionalReviewTriageResultDto,
  ReportInterpretationDto,
} from './index';

type Assert<T extends true> = T;

type IsExact<A, B> =
  (<T>() => T extends A ? 1 : 2) extends
  (<T>() => T extends B ? 1 : 2)
    ? (<T>() => T extends B ? 1 : 2) extends
        (<T>() => T extends A ? 1 : 2)
      ? true
      : false
    : false;

type HasKeys<T, K extends PropertyKey> = Exclude<K, keyof T> extends never
  ? true
  : false;

type TupleValue<T extends readonly unknown[]> = T[number];

type NotificationEndpointCatalog = (typeof API_ENDPOINTS)['notifications'];

type _NotificationRoutesExposeInboxAndQueue = Assert<
  HasKeys<
    NotificationEndpointCatalog,
    | 'list'
    | 'enqueue'
    | 'livestreamReminders'
    | 'unreadCount'
    | 'markDelivered'
    | 'markRead'
    | 'markFailed'
  >
>;

type _NotificationRouteBase = Assert<
  IsExact<(typeof API_ROUTES)['notifications'], '/notifications'>
>;

type ConsultationEndpointCatalog = (typeof API_ENDPOINTS)['consultations'];

type _ConsultationRoutesExposeSpecialistTriage = Assert<
  HasKeys<ConsultationEndpointCatalog, 'triageSpecialist'>
>;

type _ConsultationTriageSpecialistRoute = Assert<
  IsExact<
    ConsultationEndpointCatalog['triageSpecialist'],
    '/consultations/triage/specialist'
  >
>;

type _NotificationListRouteMatchesBase = Assert<
  IsExact<NotificationEndpointCatalog['list'], (typeof API_ROUTES)['notifications']>
>;

type _NotificationEnqueueRouteMatchesBase = Assert<
  IsExact<
    NotificationEndpointCatalog['enqueue'],
    (typeof API_ROUTES)['notifications']
  >
>;

type _NotificationTypeCatalogMatchesUnion = Assert<
  IsExact<NotificationType, TupleValue<typeof NOTIFICATION_TYPES>>
>;

type _NotificationChannelCatalogMatchesUnion = Assert<
  IsExact<NotificationChannel, TupleValue<typeof NOTIFICATION_CHANNELS>>
>;

type _NotificationStatusCatalogMatchesUnion = Assert<
  IsExact<NotificationStatus, TupleValue<typeof NOTIFICATION_STATUSES>>
>;

type _NotificationPriorityCatalogMatchesUnion = Assert<
  IsExact<NotificationPriority, TupleValue<typeof NOTIFICATION_PRIORITIES>>
>;

type _NotificationDeferPolicyCatalogMatchesUnion = Assert<
  IsExact<NotificationDeferPolicy, TupleValue<typeof NOTIFICATION_DEFER_POLICIES>>
>;

type _NotificationSafetyOverrideCatalogMatchesUnion = Assert<
  IsExact<
    NotificationSafetyOverrideReason,
    TupleValue<typeof NOTIFICATION_SAFETY_OVERRIDE_REASONS>
  >
>;

type _NotificationTagCatalogMatchesUnion = Assert<
  IsExact<NotificationTag, TupleValue<typeof NOTIFICATION_TAGS>>
>;

type _CreatorActionNotificationTagsStayPublic = Assert<
  IsExact<
    CreatorActionNotificationTag,
    TupleValue<typeof CREATOR_ACTION_NOTIFICATION_TAGS>
  >
>;

type _NestPulseCreatorActionTypeStaysInNotificationTypes = Assert<
  IsExact<
    NestPulseCreatorActionNotificationType,
    typeof NEST_PULSE_CREATOR_ACTION_NOTIFICATION_TYPE
  >
>;

type _NotificationDtoUsesNotificationEnums = Assert<
  IsExact<NotificationDto['type'], NotificationType>
>;

type _NotificationDtoChannelsUseNotificationEnums = Assert<
  IsExact<NotificationDto['channels'], ReadonlyArray<NotificationChannel>>
>;

type _NotificationDtoPriorityUsesNotificationEnums = Assert<
  IsExact<NotificationDto['priority'], NotificationPriority>
>;

type _NotificationDtoTagsUseNotificationEnums = Assert<
  IsExact<NotificationDto['tags'], ReadonlyArray<NotificationTag>>
>;

type _NotificationDtoStatusUsesNotificationEnums = Assert<
  IsExact<NotificationDto['status'], NotificationStatus>
>;

type _NotificationDtoPacingIsPublic = Assert<
  IsExact<NotificationDto['pacing'], NotificationPacingDto>
>;

type _NotificationPacingUsesPriorityEnum = Assert<
  IsExact<NotificationPacingDto['priority'], NotificationPriority>
>;

type _NotificationPacingUsesDeferPolicyEnum = Assert<
  IsExact<NotificationPacingDto['deferPolicy'], NotificationDeferPolicy>
>;

type _NotificationPacingUsesSafetyOverrideEnum = Assert<
  IsExact<
    NonNullable<NotificationPacingDto['overrideReason']>,
    NotificationSafetyOverrideReason
  >
>;

type _EnqueueNotificationTypeUsesNotificationEnums = Assert<
  IsExact<NonNullable<EnqueueNotificationDto['type']>, NotificationType>
>;

type _EnqueueNotificationChannelsUseNotificationEnums = Assert<
  IsExact<
    NonNullable<EnqueueNotificationDto['channels']>,
    ReadonlyArray<NotificationChannel>
  >
>;

type _EnqueueNotificationPriorityUsesNotificationEnums = Assert<
  IsExact<NonNullable<EnqueueNotificationDto['priority']>, NotificationPriority>
>;

type _EnqueueNotificationTagsUseNotificationEnums = Assert<
  IsExact<NonNullable<EnqueueNotificationDto['tags']>, ReadonlyArray<NotificationTag>>
>;

type _EnqueueNotificationDeferPolicyUsesNotificationEnums = Assert<
  IsExact<
    NonNullable<EnqueueNotificationDto['deferPolicy']>,
    NotificationDeferPolicy
  >
>;

type _NestPulseCreatorActionPayloadIsEnqueueable = Assert<
  NestPulseCreatorActionNotificationPayloadDto extends EnqueueNotificationDto
    ? true
    : false
>;

type _NestPulseCreatorActionPayloadTypeIsCreatorAction = Assert<
  IsExact<
    NestPulseCreatorActionNotificationPayloadDto['type'],
    NestPulseCreatorActionNotificationType
  >
>;

type _NestPulseCreatorActionResultPayloadIsPublic = Assert<
  IsExact<
    NestPulseCreatorActionNotificationResultDto['payload'],
    NestPulseCreatorActionNotificationPayloadDto
  >
>;

type _NestPulseCreatorActionResultEnqueuedUsesNotificationDto = Assert<
  IsExact<
    NonNullable<NestPulseCreatorActionNotificationResultDto['enqueued']>,
    NotificationDto
  >
>;

type _NestPulseActionResultNotificationUsesCreatorActionResult = Assert<
  IsExact<
    NonNullable<NestPulseActionResultDto['notification']>,
    NestPulseCreatorActionNotificationResultDto
  >
>;

type ReportInterpretationConfidenceDisclosureDto =
  ReportInterpretationDto['confidenceDisclosure'];

type _CreateReportInterpretationAcceptsMobileMetadataOnlyFields = Assert<
  HasKeys<
    CreateReportInterpretationDto,
    | 'reportId'
    | 'healthRecordId'
    | 'sourceLabel'
    | 'sourceType'
    | 'observations'
    | 'questions'
    | 'consentScope'
    | 'metadata'
  >
>;

type _CreateReportInterpretationObservationsAcceptListOrString = Assert<
  IsExact<
    NonNullable<CreateReportInterpretationDto['observations']>,
    ReadonlyArray<string> | string
  >
>;

type _CreateReportInterpretationQuestionsAcceptListOrString = Assert<
  IsExact<
    NonNullable<CreateReportInterpretationDto['questions']>,
    ReadonlyArray<string> | string
  >
>;

type _ReportInterpretationCarriesMobileMetadataOnlyFields = Assert<
  HasKeys<
    ReportInterpretationDto,
    | 'reportId'
    | 'healthRecordId'
    | 'sourceLabel'
    | 'sourceType'
    | 'observations'
    | 'suggestedQuestions'
    | 'confidenceDisclosure'
  >
>;

type _ReportInterpretationObservationsAreReadonlyStrings = Assert<
  IsExact<ReportInterpretationDto['observations'], ReadonlyArray<string>>
>;

type _ReportInterpretationSuggestedQuestionsAreReadonlyStrings = Assert<
  IsExact<ReportInterpretationDto['suggestedQuestions'], ReadonlyArray<string>>
>;

type _ReportInterpretationConfidenceContextIsNonDiagnosticFlow = Assert<
  IsExact<
    ReportInterpretationConfidenceDisclosureDto['context'],
    'report_interpretation'
  >
>;

type _AiConfidenceDisclosureExposesProviderDiscovery = Assert<
  HasKeys<
    AiConfidenceDisclosureDto,
    'providerDiscoveryHint' | 'providerDiscoveryRoute'
  >
>;

type _ReportInterpretationConfidenceDisclosureExposesProviderDiscovery = Assert<
  HasKeys<
    ReportInterpretationConfidenceDisclosureDto,
    'providerDiscoveryHint' | 'providerDiscoveryRoute'
  >
>;

type _ReportInterpretationProviderDiscoveryHintIsOptionalString = Assert<
  IsExact<
    ReportInterpretationConfidenceDisclosureDto['providerDiscoveryHint'],
    string | undefined
  >
>;

type _ReportInterpretationProviderDiscoveryRouteIsOptionalString = Assert<
  IsExact<
    ReportInterpretationConfidenceDisclosureDto['providerDiscoveryRoute'],
    string | undefined
  >
>;

type _ProfessionalReviewTriageRequestCarriesReportEscalationContext = Assert<
  HasKeys<ProfessionalReviewTriageRequestDto, 'symptom' | 'source' | 'reportId'>
>;

type _ProfessionalReviewTriageSourceIsReportInterpretationOnly = Assert<
  IsExact<ProfessionalReviewTriageRequestDto['source'], 'report_interpretation' | undefined>
>;

type _ProfessionalReviewTriageResultShape = Assert<
  HasKeys<ProfessionalReviewTriageResultDto, 'symptom' | 'suggestedSpecialist' | 'escalation'>
>;

type _ProfessionalReviewTriageEscalationModeIsProfessionalReview = Assert<
  IsExact<ProfessionalReviewTriageEscalationDto['mode'], 'professional_review'>
>;

type _ProfessionalReviewTriageEscalationSourceCarriesReportInterpretation = Assert<
  IsExact<ProfessionalReviewTriageEscalationDto['source'], 'report_interpretation'>
>;

type _ProfessionalReviewTriageEscalationReportIdIsString = Assert<
  IsExact<ProfessionalReviewTriageEscalationDto['reportId'], string>
>;

type _MedicalProviderDiscoveryDisclosureShape = Assert<
  HasKeys<
    MedicalProviderDiscoveryDisclosureDto,
    'mode' | 'allowedTypes' | 'queryContext' | 'safetyCopy'
  >
>;

type _MedicalProviderDiscoveryModeIsProfessionalReview = Assert<
  IsExact<MedicalProviderDiscoveryDisclosureDto['mode'], 'professional_review'>
>;

type _MedicalProviderDiscoveryAllowedTypesAreDoctorsOrHospitals = Assert<
  IsExact<
    TupleValue<MedicalProviderDiscoveryDisclosureDto['allowedTypes']>,
    'professional' | 'hospital'
  >
>;

type _MedicalProviderDiscoveryContextCarriesReportRouteState = Assert<
  HasKeys<
    MedicalProviderDiscoveryDisclosureDto['queryContext'],
    'source' | 'reportId' | 'district' | 'lat' | 'lng' | 'radiusKm'
  >
>;

type _MedicalProviderDiscoveryCoordinatesAreOptionalNumbers = Assert<
  IsExact<
    MedicalProviderDiscoveryDisclosureDto['queryContext']['lat'],
    number | undefined
  >
>;

type _MedicalProviderDiscoverySearchResponseShape = Assert<
  HasKeys<MedicalProviderDiscoverySearchResponseDto, 'search' | 'providerDiscovery'>
>;

type _MedicalProviderDiscoverySearchResultsUseMedicalSearchResults = Assert<
  IsExact<
    TupleValue<MedicalProviderDiscoverySearchResponseDto['search']['results']>,
    MedicalSearchResultDto
  >
>;
