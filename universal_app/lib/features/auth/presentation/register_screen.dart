import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/app_colors.dart';
import '../data/auth_models.dart';
import '../providers/auth_provider.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  UserRole _role = UserRole.customer;
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _mobileCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();

  // Vendor fields
  final _businessNameCtrl = TextEditingController();
  final _gstCtrl = TextEditingController();
  final _panCtrl = TextEditingController();
  final _cityCtrl = TextEditingController(text: 'Tirupati');
  final _bankAccCtrl = TextEditingController();
  final _ifscCtrl = TextEditingController();

  // Delivery fields
  final _vehicleTypeCtrl = TextEditingController(text: 'Tata Ace Mini Truck');
  final _vehicleNoCtrl = TextEditingController();
  final _licenseCtrl = TextEditingController();

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _mobileCtrl.dispose();
    _passwordCtrl.dispose();
    _businessNameCtrl.dispose();
    _gstCtrl.dispose();
    _panCtrl.dispose();
    _cityCtrl.dispose();
    _bankAccCtrl.dispose();
    _ifscCtrl.dispose();
    _vehicleTypeCtrl.dispose();
    _vehicleNoCtrl.dispose();
    _licenseCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final payload = <String, dynamic>{
      'role': _role.value,
      'name': _nameCtrl.text.trim(),
      'email': _emailCtrl.text.trim(),
      'mobileNumber': _mobileCtrl.text.trim(),
      'password': _passwordCtrl.text,
    };
    if (_role == UserRole.vendor) {
      payload['businessName'] = _businessNameCtrl.text.trim();
      payload['gstNumber'] = _gstCtrl.text.trim();
      payload['panNumber'] = _panCtrl.text.trim();
      payload['location'] = '${_cityCtrl.text.trim()}, AP';
      payload['address'] = {'city': _cityCtrl.text.trim(), 'state': 'Andhra Pradesh'};
      payload['bankDetails'] = {
        'accountNumber': _bankAccCtrl.text.trim(),
        'ifsc': _ifscCtrl.text.trim(),
      };
      payload['kycDocuments'] = {
        'aadhaarDoc': 'submitted-in-app.pdf',
        'panDoc': _panCtrl.text.trim().isNotEmpty ? 'pan-submitted.pdf' : '',
        'gstDoc': _gstCtrl.text.trim().isNotEmpty ? 'gst-submitted.pdf' : '',
      };
    } else if (_role == UserRole.delivery) {
      payload['vehicleType'] = _vehicleTypeCtrl.text.trim();
      payload['vehicleNumber'] = _vehicleNoCtrl.text.trim();
      payload['drivingLicenseNumber'] = _licenseCtrl.text.trim();
    }

    await ref.read(authProvider.notifier).register(payload);
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Create Dawn Woods Account'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () => context.go('/login'),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Select Account Type', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                const SizedBox(height: 10),
                SegmentedButton<UserRole>(
                  segments: const [
                    ButtonSegment(value: UserRole.customer, label: Text('Customer')),
                    ButtonSegment(value: UserRole.vendor, label: Text('Vendor')),
                    ButtonSegment(value: UserRole.delivery, label: Text('Delivery')),
                  ],
                  selected: {_role},
                  onSelectionChanged: (s) => setState(() => _role = s.first),
                ),
                const SizedBox(height: 10),
                if (_role != UserRole.customer)
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.warningBg,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: const Text(
                      'Note: Vendor & Delivery accounts remain Pending until verified and approved on the Admin Web Portal.',
                      style: TextStyle(fontSize: 12, color: Color(0xFF92400E), fontWeight: FontWeight.w600),
                    ),
                  ),
                const SizedBox(height: 16),

                if (auth.errorMessage != null) ...[
                  Text(auth.errorMessage!, style: const TextStyle(color: AppColors.danger, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 12),
                ],

                TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Full Name')),
                const SizedBox(height: 12),
                TextField(controller: _emailCtrl, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email Address')),
                const SizedBox(height: 12),
                TextField(controller: _mobileCtrl, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Mobile Number (+91...)')),
                const SizedBox(height: 12),
                TextField(controller: _passwordCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Password (min 8 chars)')),

                if (_role == UserRole.vendor) ...[
                  const SizedBox(height: 18),
                  const Text('Workshop & KYC Details', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                  const SizedBox(height: 10),
                  TextField(controller: _businessNameCtrl, decoration: const InputDecoration(labelText: 'Workshop / Business Name')),
                  const SizedBox(height: 10),
                  TextField(controller: _cityCtrl, decoration: const InputDecoration(labelText: 'City / Hub')),
                  const SizedBox(height: 10),
                  TextField(controller: _gstCtrl, decoration: const InputDecoration(labelText: 'GST Number (optional)')),
                  const SizedBox(height: 10),
                  TextField(controller: _panCtrl, decoration: const InputDecoration(labelText: 'PAN Number')),
                  const SizedBox(height: 10),
                  TextField(controller: _bankAccCtrl, decoration: const InputDecoration(labelText: 'Bank Account Number')),
                  const SizedBox(height: 10),
                  TextField(controller: _ifscCtrl, decoration: const InputDecoration(labelText: 'IFSC Code')),
                ],

                if (_role == UserRole.delivery) ...[
                  const SizedBox(height: 18),
                  const Text('Vehicle & License Details', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                  const SizedBox(height: 10),
                  TextField(controller: _vehicleTypeCtrl, decoration: const InputDecoration(labelText: 'Vehicle Type (e.g. Tata Ace)')),
                  const SizedBox(height: 10),
                  TextField(controller: _vehicleNoCtrl, decoration: const InputDecoration(labelText: 'Vehicle Registration Number')),
                  const SizedBox(height: 10),
                  TextField(controller: _licenseCtrl, decoration: const InputDecoration(labelText: 'Commercial Driving License No.')),
                ],

                const SizedBox(height: 20),
                ElevatedButton(
                  onPressed: auth.isBusy ? null : _submit,
                  child: auth.isBusy
                      ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : Text(_role == UserRole.customer ? 'Register & Enter Store' : 'Submit for Admin Approval'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
