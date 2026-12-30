import 'package:flutter/material.dart';

import '../models/marketplace_models.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';

/// What a seller can do with one of their own ads.
enum AdAction { pause, deactivate, resume, markSold, delete }

const _soldReason = 'Sold';
const _otherReason = 'Other reason';
const _deactivationReasons = [
  _soldReason,
  'I do not want to sell it anymore',
  'I am not getting enough response',
  'I will post a new ad',
  _otherReason,
];

/// Asks first where the action cannot be undone, then does it and tells the
/// seller how it ended.
Future<void> runAdAction(
  BuildContext context,
  AdAction action,
  ListingItem item,
) async {
  final state = AppScope.of(context);
  final messenger = ScaffoldMessenger.of(context);
  String? reason;
  if (action == AdAction.deactivate) {
    reason = await showDialog<String>(
      context: context,
      builder: (_) => _DeactivateDialog(title: item.title),
    );
    if (reason == null || !context.mounted) return;
    if (reason == _soldReason) action = AdAction.markSold;
  }
  final question = switch (reason == null ? action : null) {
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
    AdAction.deactivate => state.deactivatePost(item.id, reason!),
    AdAction.resume => state.resumePost(item.id),
    AdAction.markSold => state.markAsSold(item.id),
    AdAction.delete => state.deletePost(item.id),
  };
  final isLive = state.listingById(item.id)?.status == PostStatus.active;
  final message = !res.success
      ? (res.errorKey ?? 'Please try again.')
      : switch (action) {
          AdAction.pause => 'Ad paused. Buyers cannot see it until you resume it.',
          AdAction.deactivate => 'Ad deactivated. Buyers cannot see it anymore.',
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

/// Asks why the ad ends. Returns null when the seller changes their mind.
class _DeactivateDialog extends StatefulWidget {
  const _DeactivateDialog({required this.title});

  final String title;

  @override
  State<_DeactivateDialog> createState() => _DeactivateDialogState();
}

class _DeactivateDialogState extends State<_DeactivateDialog> {
  final _otherCtrl = TextEditingController();
  String? _reason;

  @override
  void dispose() {
    _otherCtrl.dispose();
    super.dispose();
  }

  String? get _result {
    if (_reason != _otherReason) return _reason;
    final text = _otherCtrl.text.trim();
    return text.length < 3 ? null : text;
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    return AlertDialog(
      title: const Text('Deactivate Ad?'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Why do you want to deactivate "${widget.title}"?'),
            const SizedBox(height: 6),
            for (final reason in _deactivationReasons)
              ListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                horizontalTitleGap: 8,
                leading: Icon(
                  reason == _reason
                      ? Icons.radio_button_checked
                      : Icons.radio_button_off,
                  color: AppColors.primaryGreen,
                ),
                title: Text(reason, style: const TextStyle(fontSize: 14)),
                onTap: () => setState(() => _reason = reason),
              ),
            if (_reason == _otherReason)
              TextField(
                controller: _otherCtrl,
                autofocus: true,
                maxLength: 200,
                onChanged: (_) => setState(() {}),
                decoration: const InputDecoration(hintText: 'Write the reason'),
              ),
            if (_reason == _soldReason)
              const Text(
                'The ad will be marked as sold and cannot be put back on sale.',
                style: TextStyle(fontSize: 12.5, color: AppColors.accentRed),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.accentRed,
            foregroundColor: AppColors.white,
            minimumSize: const Size(96, 40),
          ),
          onPressed:
              result == null ? null : () => Navigator.of(context).pop(result),
          child: Text(_reason == _soldReason ? 'Mark as Sold' : 'Deactivate'),
        ),
      ],
    );
  }
}
