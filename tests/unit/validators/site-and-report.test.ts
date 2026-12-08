import { describe, it, expect } from "vitest";
import { createSiteSchema } from "../../../src/validators/site.js";
import { createAnalyticsReportSchema, updateAnalyticsReportSchema } from "../../../src/validators/analytics-report.js";

const ID = "11111111-1111-4111-8111-111111111111";

describe("createSiteSchema", () => {
  it("accepts a name alone, and a full site", () => {
    expect(createSiteSchema.safeParse({ name: "Acme" }).success).toBe(true);
    expect(
      createSiteSchema.safeParse({
        name: "Acme",
        domain: "acme.com",
        stagingDomain: "staging.acme.com",
        ga4PropertyId: "123456789",
        ga4ServiceAccountId: ID,
        sanityConfig: { projectId: "abc123", prodDataset: "production", stagingDataset: "staging" },
        githubRepo: { repoUrl: "https://github.com/acme/site", stagingBranch: "staging" },
      }).success
    ).toBe(true);
  });

  it("lowercases domains and rejects a scheme or path", () => {
    const result = createSiteSchema.safeParse({ name: "Acme", domain: "Acme.COM" });
    expect(result.success && result.data.domain).toBe("acme.com");
    for (const domain of ["https://acme.com", "acme.com/path", "acme", "-acme.com"]) {
      expect(createSiteSchema.safeParse({ name: "Acme", domain }).success).toBe(false);
    }
  });

  it("requires a numeric GA4 property id and a UUID service account", () => {
    expect(createSiteSchema.safeParse({ name: "Acme", ga4PropertyId: "G-ABC123" }).success).toBe(false);
    expect(createSiteSchema.safeParse({ name: "Acme", ga4ServiceAccountId: "nope" }).success).toBe(false);
  });

  it("requires every Sanity field together, and a GitHub URL", () => {
    expect(createSiteSchema.safeParse({ name: "Acme", sanityConfig: { projectId: "abc" } }).success).toBe(false);
    expect(
      createSiteSchema.safeParse({ name: "Acme", githubRepo: { repoUrl: "https://gitlab.com/acme/site" } }).success
    ).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(createSiteSchema.safeParse({ name: "Acme", clientId: "x" }).success).toBe(false);
  });
});

describe("createAnalyticsReportSchema", () => {
  const base = { siteId: ID, cron: "0 9 * * 2", lookback: "last_week" };

  it("accepts a report, defaulting enabled and channelIds", () => {
    const result = createAnalyticsReportSchema.safeParse(base);
    expect(result.success && result.data).toMatchObject({ enabled: true, channelIds: [] });
  });

  it("accepts crons that fire at most once a day", () => {
    for (const cron of ["0 9 * * 2", "0 8 1 * *", "30 6 * * 1-5", "0 9 1,15 * *", "0 9 */2 * *", "0 0 29 2 *", "05 09 * * 2"]) {
      expect(createAnalyticsReportSchema.safeParse({ ...base, cron }).success, cron).toBe(true);
    }
  });

  it("rejects crons that can fire more than once a day (SOL-56)", () => {
    for (const cron of ["* * * * *", "*/15 * * * *", "0 9,17 * * *", "0 9-17 * * *", "0,30 9 * * *", "0 */2 * * *"]) {
      expect(createAnalyticsReportSchema.safeParse({ ...base, cron }).success, cron).toBe(false);
    }
  });

  it("rejects crons that never fire, are out of range or aren't 5 numeric fields", () => {
    for (const cron of [
      "0 9 31 2 *", // never fires
      "0 9 30 2 *",
      "60 9 * * *", // out of range
      "0 24 * * *",
      "0 9 32 * *",
      "0 9 * 13 *",
      "0 9 * *", // 4 fields
      "0 0 9 * * *", // 6 fields (would read as seconds)
      "@weekly",
      "0 9 * * TUE", // names
      "0 9 L * *", // croner extensions
      "0 9 * * +1",
      "",
    ]) {
      expect(createAnalyticsReportSchema.safeParse({ ...base, cron }).success, cron).toBe(false);
    }
  });

  it("stores the cron with single spaces", () => {
    const result = createAnalyticsReportSchema.safeParse({ ...base, cron: "  0   9 *\t* 2 " });
    expect(result.success && result.data.cron).toBe("0 9 * * 2");
  });

  it("only accepts the lookbacks the database allows", () => {
    for (const lookback of ["last_week", "last_month", "last_7_days", "last_28_days"]) {
      expect(createAnalyticsReportSchema.safeParse({ ...base, lookback }).success).toBe(true);
    }
    expect(createAnalyticsReportSchema.safeParse({ ...base, lookback: "last_year" }).success).toBe(false);
  });

  it("rejects a repeated channel and a non-UUID site", () => {
    expect(createAnalyticsReportSchema.safeParse({ ...base, channelIds: [ID, ID.toUpperCase()] }).success).toBe(false);
    expect(createAnalyticsReportSchema.safeParse({ ...base, siteId: "nope" }).success).toBe(false);
  });
});

describe("updateAnalyticsReportSchema", () => {
  it("accepts an ISO timestamp with an offset", () => {
    for (const lastRunAt of ["2026-12-07T09:00:00Z", "2026-12-07T09:00:00.000Z", "2026-12-07T18:00:00+09:00"]) {
      expect(updateAnalyticsReportSchema.safeParse({ lastRunAt }).success, lastRunAt).toBe(true);
    }
  });

  it("rejects a timestamp without an offset, a non-timestamp, a missing field and unknown fields", () => {
    for (const body of [
      { lastRunAt: "2026-12-07T09:00:00" },
      { lastRunAt: "2026-12-07" },
      { lastRunAt: "yesterday" },
      { lastRunAt: null },
      {},
      { lastRunAt: "2026-12-07T09:00:00Z", enabled: false },
    ]) {
      expect(updateAnalyticsReportSchema.safeParse(body).success, JSON.stringify(body)).toBe(false);
    }
  });
});
