import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../theme/app_colors.dart';

final _inrFormat = NumberFormat.currency(
  locale: 'en_IN',
  symbol: '₹',
  decimalDigits: 0,
);

String formatInrRupees(num amount) => _inrFormat.format(amount.round());

String formatInrPaise(int paise) => _inrFormat.format((paise / 100).round());

const List<String> kOrderPipelineStages = [
  'order_placed',
  'vendor_accepted',
  'preparing',
  'ready_for_pickup',
  'received_by_admin',
  'out_for_delivery',
  'delivered',
];

String orderStatusLabel(String status) {
  switch (status) {
    case 'order_placed':
      return 'Order Placed';
    case 'vendor_accepted':
      return 'Vendor Accepted';
    case 'preparing':
      return 'Crafting in Workshop';
    case 'ready_for_pickup':
      return 'Ready for Hub QC';
    case 'received_by_admin':
      return 'Hub QC Verified';
    case 'out_for_delivery':
      return 'Out for Delivery';
    case 'delivered':
      return 'Delivered';
    case 'rejected':
      return 'Rejected';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}

Color orderStatusColor(String status) {
  switch (status) {
    case 'order_placed':
      return AppColors.warning;
    case 'vendor_accepted':
    case 'preparing':
      return AppColors.info;
    case 'ready_for_pickup':
    case 'received_by_admin':
      return AppColors.secondary;
    case 'out_for_delivery':
      return AppColors.mapsBlue;
    case 'delivered':
      return AppColors.success;
    case 'rejected':
    case 'cancelled':
      return AppColors.danger;
    default:
      return AppColors.textSecondary;
  }
}

Color orderStatusBg(String status) {
  switch (status) {
    case 'order_placed':
      return AppColors.warningBg;
    case 'vendor_accepted':
    case 'preparing':
      return AppColors.infoBg;
    case 'ready_for_pickup':
    case 'received_by_admin':
      return AppColors.secondaryContainer;
    case 'out_for_delivery':
      return AppColors.infoBg;
    case 'delivered':
      return AppColors.successBg;
    case 'rejected':
    case 'cancelled':
      return AppColors.dangerBg;
    default:
      return AppColors.surfaceVariant;
  }
}
