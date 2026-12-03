import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/app_colors.dart';
import '../providers/auth_provider.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _identifierCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  bool _useOtpMode = false;
  bool _otpSent = false;
  bool _obscurePassword = true;

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _passwordCtrl.dispose();
    _otpCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final id = _identifierCtrl.text.trim();
    if (id.isEmpty) return;

    final notifier = ref.read(authProvider.notifier);
    if (_useOtpMode) {
      if (!_otpSent) {
        final devOtp = await notifier.requestOtp(id);
        if (mounted && devOtp != null) {
          setState(() => _otpSent = true);
          _otpCtrl.text = devOtp;
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Localhost Test OTP: $devOtp (auto-filled)')),
          );
        }
      } else {
        await notifier.verifyOtp(id, _otpCtrl.text);
      }
    } else {
      await notifier.loginWithPassword(id, _passwordCtrl.text);
    }
  }

  void _fillDemo(String email, String password) {
    setState(() {
      _useOtpMode = false;
      _otpSent = false;
      _identifierCtrl.text = email;
      _passwordCtrl.text = password;
    });
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: AppColors.primary,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: const Row(
                      children: [
                        CircleAvatar(
                          radius: 26,
                          backgroundColor: AppColors.goldAccent,
                          child: Icon(Icons.chair_rounded, color: AppColors.primary, size: 28),
                        ),
                        SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'DAWN WOODS',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 22,
                                  fontWeight: FontWeight.w900,
                                  letterSpacing: 1,
                                ),
                              ),
                              SizedBox(height: 2),
                              Text(
                                'Unified Login · Customer, Vendor & Delivery',
                                style: TextStyle(color: Color(0xFFD9E6DE), fontSize: 12),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 22),

                  const Text(
                    'Sign In to Your Workspace',
                    style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Your profile automatically opens your Customer Store, Vendor Studio, or Delivery Fleet portal.',
                    style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
                  ),
                  const SizedBox(height: 18),

                  if (auth.errorMessage != null) ...[
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.dangerBg,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.danger.withValues(alpha: 0.3)),
                      ),
                      child: Text(
                        auth.errorMessage!,
                        style: const TextStyle(color: AppColors.danger, fontSize: 13, fontWeight: FontWeight.w600),
                      ),
                    ),
                    const SizedBox(height: 14),
                  ],

                  SegmentedButton<bool>(
                    segments: const [
                      ButtonSegment(value: false, label: Text('Password'), icon: Icon(Icons.lock_outline)),
                      ButtonSegment(value: true, label: Text('OTP Login'), icon: Icon(Icons.sms_outlined)),
                    ],
                    selected: {_useOtpMode},
                    onSelectionChanged: (s) => setState(() {
                      _useOtpMode = s.first;
                      _otpSent = false;
                    }),
                  ),
                  const SizedBox(height: 16),

                  TextField(
                    controller: _identifierCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Email or Mobile Number',
                      prefixIcon: Icon(Icons.person_outline),
                      hintText: 'e.g. user@dawnwoods.com or 9876543210',
                    ),
                  ),
                  const SizedBox(height: 12),

                  if (!_useOtpMode)
                    TextField(
                      controller: _passwordCtrl,
                      obscureText: _obscurePassword,
                      decoration: InputDecoration(
                        labelText: 'Password',
                        prefixIcon: const Icon(Icons.lock_outline),
                        suffixIcon: IconButton(
                          icon: Icon(_obscurePassword ? Icons.visibility_off : Icons.visibility),
                          onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                        ),
                      ),
                    ),

                  if (_useOtpMode && _otpSent)
                    TextField(
                      controller: _otpCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Enter 6-Digit OTP',
                        prefixIcon: Icon(Icons.pin_outlined),
                      ),
                    ),

                  const SizedBox(height: 18),
                  ElevatedButton(
                    onPressed: auth.isBusy ? null : _submit,
                    child: auth.isBusy
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                          )
                        : Text(
                            _useOtpMode
                                ? (_otpSent ? 'Verify OTP & Sign In' : 'Send OTP')
                                : 'Sign In',
                          ),
                  ),

                  const SizedBox(height: 14),
                  OutlinedButton.icon(
                    onPressed: () => context.go('/register'),
                    icon: const Icon(Icons.person_add_alt_1_outlined),
                    label: const Text('Create Account (Customer / Vendor / Delivery)'),
                  ),

                  const SizedBox(height: 22),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceVariant,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.outline),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Quick Test Accounts (1 Per Role)',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.primary),
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            ActionChip(
                              avatar: const Icon(Icons.storefront, size: 16),
                              label: const Text('Customer'),
                              onPressed: () => _fillDemo('user@dawnwoods.com', 'Password@123'),
                            ),
                            ActionChip(
                              avatar: const Icon(Icons.handyman, size: 16),
                              label: const Text('Vendor'),
                              onPressed: () => _fillDemo('vendor@dawnwoods.com', 'Password@123'),
                            ),
                            ActionChip(
                              avatar: const Icon(Icons.local_shipping, size: 16),
                              label: const Text('Delivery'),
                              onPressed: () => _fillDemo('driver@dawnwoods.com', 'Password@123'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
