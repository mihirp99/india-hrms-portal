import { z } from "zod";

export const NOTIFICATION_TYPE = /^[a-z0-9][a-z0-9._-]{0,59}$/;

/** Input of notify(). linkPath is checked separately by sanitizeLinkPath so a bad link never loses the alert itself. */
export const notifyInputSchema = z
  .object({
    userId: z.uuid().optional(),
    userIds: z.array(z.uuid()).max(500).optional(),
    type: z.string().regex(NOTIFICATION_TYPE, "type must be a short lowercase key such as approval.requested"),
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(2000),
    linkPath: z.string().max(500).nullish(),
    email: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.userId) !== Boolean(v.userIds), "Pass exactly one of userId or userIds.");

export type NotifyInput = z.input<typeof notifyInputSchema>;

export const notificationIdSchema = z.uuid();
