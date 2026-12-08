import { z } from "zod";
import { checkReportCron } from "../lib/cron.js";
import { LOOKBACKS } from "../lib/schema.js";

const uuid = z
  .string()
  .uuid()
  .transform((id) => id.toLowerCase());

// Five fields (minute hour day-of-month month day-of-week), read in the
// client's timezone, e.g. "0 9 * * 2" for Tuesdays at 9am. It must fire, and
// at most once a day: see src/lib/cron.ts. Stored with single spaces.
const cron = z.string().transform((value, ctx) => {
  const result = checkReportCron(value);
  if (!result.ok) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: result.message, params: { reason: result.reason } });
    return z.NEVER;
  }
  return result.cron;
});

export const createAnalyticsReportSchema = z
  .object({
    // A reference: must be one of this client's sites.
    siteId: uuid,
    enabled: z.boolean().default(true),
    cron,
    // Matches analytics_reports_lookback_check.
    lookback: z.enum(LOOKBACKS),
    // References: the client's channels the report is sent to.
    channelIds: z
      .array(uuid)
      .default([])
      .refine((ids) => new Set(ids).size === ids.length, { message: "Channel listed more than once" }),
  })
  .strict();

export type CreateAnalyticsReportInput = z.infer<typeof createAnalyticsReportSchema>;

// SOL-56: sol-report records the occurrence it last sent. An ISO 8601
// timestamp with an explicit offset ("Z" or "+09:00"), so it can't be read in
// the wrong timezone.
export const updateAnalyticsReportSchema = z
  .object({
    lastRunAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type UpdateAnalyticsReportInput = z.infer<typeof updateAnalyticsReportSchema>;
