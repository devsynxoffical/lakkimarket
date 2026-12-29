import { ReportReason, SupportMessageType } from '@prisma/client';
import { z } from 'zod';

export const blockUserSchema = z
  .object({
    userId: z.string().uuid('userId must be a valid UUID'),
  })
  .strict();

export const reportUserSchema = z
  .object({
    reportedUserId: z.string().uuid('reportedUserId must be a valid UUID'),
    conversationId: z
      .string()
      .uuid('conversationId must be a valid UUID')
      .optional(),
    reason: z.nativeEnum(ReportReason),
    details: z.string().trim().max(1000).optional(),
  })
  .strict();

export const reportListingSchema = z
  .object({
    listingId: z.string().uuid('listingId must be a valid UUID'),
    reason: z.nativeEnum(ReportReason),
    details: z.string().trim().max(1000).optional(),
  })
  .strict();

/// The app sends `targetType: "SUPPORT_PROBLEM"` along with fields that are not
/// needed here (`targetId`, `reason`); those are ignored.
export const supportMessageSchema = z.object({
  targetType: z
    .enum(['SUPPORT_PROBLEM', 'SUPPORT_FEEDBACK', 'SUPPORT_SUGGESTION'])
    .transform((v) => v.slice('SUPPORT_'.length) as SupportMessageType),
  details: z
    .string()
    .trim()
    .min(5, 'Please enter at least 5 characters.')
    .max(2000, 'Your message is too long.'),
  contact: z.string().trim().max(120).optional(),
});

export type SupportMessageInput = z.infer<typeof supportMessageSchema>;
export type ReportUserInput = z.infer<typeof reportUserSchema>;
export type ReportListingInput = z.infer<typeof reportListingSchema>;
