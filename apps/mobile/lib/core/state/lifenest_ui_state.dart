enum LifeNestAsyncStatus { idle, loading, refreshing, loaded, empty, failed }

enum LifeNestButtonState {
  enabled,
  pressed,
  disabled,
  loading,
  destructive,
  quiet,
}

enum LifeNestChipState { selected, unselected, disabled, safety, verified }

enum LifeNestCardState { standard, actionable, locked, warning, empty }

enum LifeNestBannerState { info, warning, safety, success, offline }

enum LifeNestSheetState { confirm, progress, failed, retry }

enum LifeNestSkeletonState { list, card, detail, media }

enum LifeNestEmptyStateKind { firstUse, noResults, noAccess, offline }

enum LifeNestErrorStateKind {
  authRequired,
  permissionDenied,
  paymentFailed,
  providerUnavailable,
  rateLimited,
  unknown,
}

enum LifeNestRequestStatus {
  requested,
  pending,
  approved,
  declined,
  expired,
  cancelled,
}

class LifeNestAsyncUiState<T> {
  final LifeNestAsyncStatus status;
  final T? data;
  final LifeNestErrorStateKind? errorKind;
  final String? message;

  const LifeNestAsyncUiState({
    required this.status,
    this.data,
    this.errorKind,
    this.message,
  });

  const LifeNestAsyncUiState.idle()
    : status = LifeNestAsyncStatus.idle,
      data = null,
      errorKind = null,
      message = null;

  const LifeNestAsyncUiState.loading({this.data, this.message})
    : status = LifeNestAsyncStatus.loading,
      errorKind = null;

  const LifeNestAsyncUiState.refreshing({this.data, this.message})
    : status = LifeNestAsyncStatus.refreshing,
      errorKind = null;

  const LifeNestAsyncUiState.loaded(T value)
    : status = LifeNestAsyncStatus.loaded,
      data = value,
      errorKind = null,
      message = null;

  const LifeNestAsyncUiState.empty({this.message})
    : status = LifeNestAsyncStatus.empty,
      data = null,
      errorKind = null;

  const LifeNestAsyncUiState.failed({
    this.data,
    this.errorKind = LifeNestErrorStateKind.unknown,
    this.message,
  }) : status = LifeNestAsyncStatus.failed;

  bool get isBusy {
    return status == LifeNestAsyncStatus.loading ||
        status == LifeNestAsyncStatus.refreshing;
  }

  bool get hasData => data != null;
  bool get hasFailed => status == LifeNestAsyncStatus.failed;

  LifeNestAsyncUiState<T> copyWith({
    LifeNestAsyncStatus? status,
    T? data,
    bool clearData = false,
    LifeNestErrorStateKind? errorKind,
    bool clearError = false,
    String? message,
    bool clearMessage = false,
  }) {
    return LifeNestAsyncUiState<T>(
      status: status ?? this.status,
      data: clearData ? null : data ?? this.data,
      errorKind: clearError ? null : errorKind ?? this.errorKind,
      message: clearMessage ? null : message ?? this.message,
    );
  }
}

class LifeNestRequestUiState {
  final LifeNestRequestStatus status;
  final String? message;

  const LifeNestRequestUiState({required this.status, this.message});

  bool get canCancel {
    return status == LifeNestRequestStatus.requested ||
        status == LifeNestRequestStatus.pending;
  }

  bool get isTerminal {
    return status == LifeNestRequestStatus.approved ||
        status == LifeNestRequestStatus.declined ||
        status == LifeNestRequestStatus.expired ||
        status == LifeNestRequestStatus.cancelled;
  }

  LifeNestRequestUiState copyWith({
    LifeNestRequestStatus? status,
    String? message,
    bool clearMessage = false,
  }) {
    return LifeNestRequestUiState(
      status: status ?? this.status,
      message: clearMessage ? null : message ?? this.message,
    );
  }
}
