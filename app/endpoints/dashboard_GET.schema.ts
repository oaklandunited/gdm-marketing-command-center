import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  brand: z.string().min(1).max(40).default("all"),
  days: z.coerce.number().int().refine((value) => [7, 30, 90].includes(value), {
    error: "days must be 7, 30 or 90",
  }).default(30),
});

export type InputType = z.input<typeof schema>;

export type AlertItem = {
  severity: "error" | "warning" | "info";
  title: string;
  detail: string;
  brandSlug: string | null;
};

export type BrandSummary = {
  slug: string;
  name: string;
  type: "own" | "client";
  status: "not_connected" | "connecting" | "live" | "paused" | "archived";
  color: string;
  domain: string | null;
  platforms: string[];
  accountCount: number;
  followers: number;
  exposure: number;
  engagementRate: number;
  postsPublished: number;
  adSpend: number;
  scheduledNext7Days: number;
  nextPost: { scheduledFor: Date; content: string | null; platforms: string[] } | null;
  monthlyAdCap: number | null;
};

export type OutputType = {
  generatedAt: Date;
  zernioConnected: boolean;
  period: { days: number; fromDate: string; toDate: string };
  brandOptions: { slug: string; name: string; color: string }[];
  kpis: {
    exposure: number;
    prevExposure: number;
    followersGained: number;
    prevFollowersGained: number;
    engagementRate: number;
    prevEngagementRate: number;
    postsPublished: number;
    prevPostsPublished: number;
    adSpend: number;
    prevAdSpend: number;
    adConversions: number;
    prevAdConversions: number;
    adClicks: number;
    currency: string;
  };
  adSeries: { date: string; spend: number; previousSpend: number }[];
  brands: BrandSummary[];
  upcomingPosts: {
    id: string;
    brandName: string;
    brandColor: string;
    scheduledFor: Date | null;
    content: string | null;
    platforms: string[];
  }[];
  failedPosts: {
    id: string;
    brandName: string;
    brandColor: string;
    scheduledFor: Date | null;
    content: string | null;
    platforms: string[];
  }[];
  accounts: {
    id: string;
    brandName: string | null;
    brandColor: string | null;
    platform: string;
    username: string | null;
    healthStatus: string | null;
    needsReconnect: boolean;
    tokenExpiresAt: Date | null;
    followers: number | null;
    issues: string[];
  }[];
  alerts: AlertItem[];
  lastSync: {
    status: "running" | "succeeded" | "failed";
    startedAt: Date;
    finishedAt: Date | null;
    error: string | null;
    warnings: string[];
  } | null;
};

export const getDashboard = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const validated = schema.parse(params);
  const query = new URLSearchParams({ brand: validated.brand, days: String(validated.days) });
  const result = await fetch(`/_api/dashboard?${query.toString()}`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};