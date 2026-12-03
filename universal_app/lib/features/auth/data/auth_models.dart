enum UserRole {
  customer('customer', 'Customer'),
  vendor('vendor', 'Vendor / Artisan'),
  delivery('delivery', 'Delivery Partner'),
  admin('admin', 'Admin');

  final String value;
  final String label;
  const UserRole(this.value, this.label);

  static UserRole fromString(String? raw) {
    for (final r in UserRole.values) {
      if (r.value == raw) return r;
    }
    return UserRole.customer;
  }
}

class UnifiedUser {
  final String id;
  final String name;
  final String email;
  final String mobileNumber;
  final UserRole role;
  final String accountStatus;
  final String? statusReason;
  final Map<String, dynamic> customerProfile;
  final Map<String, dynamic> vendorProfile;
  final Map<String, dynamic> deliveryProfile;

  const UnifiedUser({
    required this.id,
    required this.name,
    required this.email,
    required this.mobileNumber,
    required this.role,
    required this.accountStatus,
    this.statusReason,
    this.customerProfile = const {},
    this.vendorProfile = const {},
    this.deliveryProfile = const {},
  });

  factory UnifiedUser.fromJson(Map<String, dynamic> json) {
    return UnifiedUser(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      mobileNumber: (json['mobileNumber'] ?? '').toString(),
      role: UserRole.fromString(json['role']?.toString()),
      accountStatus: (json['accountStatus'] ?? 'active').toString(),
      statusReason: json['statusReason']?.toString(),
      customerProfile: (json['customerProfile'] as Map?)?.cast<String, dynamic>() ?? const {},
      vendorProfile: (json['vendorProfile'] as Map?)?.cast<String, dynamic>() ?? const {},
      deliveryProfile: (json['deliveryProfile'] as Map?)?.cast<String, dynamic>() ?? const {},
    );
  }
}

enum AuthStatus { initializing, unauthenticated, authenticated, pendingApproval, blocked }

class AuthState {
  final AuthStatus status;
  final UnifiedUser? user;
  final String? errorMessage;
  final bool isBusy;

  const AuthState({
    required this.status,
    this.user,
    this.errorMessage,
    this.isBusy = false,
  });

  const AuthState.initializing() : this(status: AuthStatus.initializing);
  const AuthState.unauthenticated([String? msg])
      : this(status: AuthStatus.unauthenticated, errorMessage: msg);
  const AuthState.authenticated(UnifiedUser user)
      : this(status: AuthStatus.authenticated, user: user);
  const AuthState.pendingApproval(String message, {UnifiedUser? user})
      : this(status: AuthStatus.pendingApproval, user: user, errorMessage: message);
  const AuthState.blocked(String message)
      : this(status: AuthStatus.blocked, errorMessage: message);

  AuthState copyWith({
    AuthStatus? status,
    UnifiedUser? user,
    String? errorMessage,
    bool? isBusy,
  }) {
    return AuthState(
      status: status ?? this.status,
      user: user ?? this.user,
      errorMessage: errorMessage,
      isBusy: isBusy ?? this.isBusy,
    );
  }
}
