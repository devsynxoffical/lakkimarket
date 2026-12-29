import 'package:flutter/material.dart';

import '../models/marketplace_models.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';

/// What a seller can do with one of their own ads.
enum AdAction { pause, resume, markSold, delete }

/// Asks first where the action cannot be undone, then does it and tells the
/// seller how it ended.
Future<void> runAdAction(
  BuildContext context,
  AdAction action,
  ListingItem item,
) async {
  final state = AppScope.of(context);
  final messenger = ScaffoldMessenger.of(context);
  final question = switch (action) {
    AdAction.markSold => (
        title: 'Mark as Sold?',
        text: 'Mark "${item.title}" as sold? It moves from the live ads to '
            'Sold and cannot be put back on sale.',
        button: 'Mark as Sold',
      ),
    AdAction.delete => (
        title: 'Delete Post?',
        text: 'Are you sure you want to delete "${item.title}"?',
        button: 'Delete',
      ),
    _ => null,
  };
  if (question != null) {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(question.title),
        content: Text(question.text),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.accentRed,
              foregroundColor: AppColors.white,
              minimumSize: const Size(96, 40),
            ),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text(question.button),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
  }
  final res = await switch (action) {
    AdAction.pause => state.pausePost(item.id),
    AdAction.resume => state.resumePost(item.id),
    AdAction.markSold => state.markAsSold(item.id),
    AdAction.delete => state.deletePost(item.id),
  };
  final isLive = state.listingById(item.id)?.status == PostStatus.active;
  final message = !res.success
      ? (res.errorKey ?? 'Please try again.')
      : switch (action) {
          AdAction.pause => 'Ad paused. Buyers cannot see it until you resume it.',
          AdAction.resume => isLive
              ? 'Your ad is live again.'
              : 'Your ad will be live again after a short review.',
          AdAction.markSold => 'Marked as sold.',
          AdAction.delete => 'Ad deleted.',
        };
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor:
            res.success ? AppColors.primaryGreen : AppColors.accentRed,
      ),
    );
}
