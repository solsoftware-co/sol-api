import { Cron } from "croner";

// An analytics report's cron (SOL-56). sol-report schedules with the same
// library, version and options, so a cron means the same thing in both
// places: croner pinned to an exact version in package.json, and these
// options. Decision note: sol-brain/sol-report/decisions/decision-cron-library.md.
//
// - mode "5-part": exactly five fields. A sixth field would otherwise be read
//   as seconds.
// - domAndDow false: when both day-of-month and day-of-week are restricted, a
//   day matching either fires (standard cron OR).
export const CRON_OPTIONS = { mode: "5-part", domAndDow: false } as const;

// Fires at most once a day: minute and hour are single numbers. The other
// three fields take numbers and * , / - only (no names, and none of croner's
// extensions such as L, # or the + AND modifier). analytics_reports_cron_check
// enforces the same shape in the database; keep the two in step.
export const REPORT_CRON_SHAPE =
  /^[0-5]?[0-9] ([01]?[0-9]|2[0-3]) [0-9*,/-]+ [0-9*,/-]+ [0-9*,/-]+$/;

export type ReportCronCheck =
  | { ok: true; cron: string }
  | { ok: false; reason: "shape" | "parse" | "never_fires"; message: string };

// Whitespace is normalised to single spaces, the form the database stores.
export function checkReportCron(input: string): ReportCronCheck {
  const cron = input.trim().split(/\s+/).join(" ");
  if (!REPORT_CRON_SHAPE.test(cron)) {
    return {
      ok: false,
      reason: "shape",
      message:
        'must be a 5-field cron that fires at most once a day: minute and hour as single numbers, e.g. "0 9 * * 2"',
    };
  }

  let next: Date | null;
  try {
    // The timezone doesn't change whether a cron ever fires.
    next = new Cron(cron, { ...CRON_OPTIONS, timezone: "UTC" }).nextRun();
  } catch (err) {
    return { ok: false, reason: "parse", message: `is not a valid cron: ${(err as Error).message}` };
  }
  if (next === null) {
    return { ok: false, reason: "never_fires", message: 'never fires (e.g. "0 9 31 2 *" asks for 31 February)' };
  }
  return { ok: true, cron };
}
