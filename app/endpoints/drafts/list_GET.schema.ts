import { z } from "zod";
import superjson from "superjson";

export const STATUS_FILTERS = ["pending_approval", "draft", "scheduled", "failed", "rejected", "cancelled", "all"] as const;

export const schema = z.object({
  status: z.enum(STATUS_FILTERS).default("pending_approval"),
  brand: z.string().min(1).max(40).default("all"),
});

export type InputType = z.input<typeof schema>;

export type DraftItem = {
  id: number;
  status: "draft" | "pending_approval" | "scheduled" | "failed" | "rejected" | "cancelled";
  source: "composer" | "spreadsheet";
  batchLabel: string | null;
  brand: { slug: string; name: string; color: string; type: "own" | "client" };
  content: string;
  targets: { accountId: string; platform: string; username: string | null; customContent: string | null }[];
  mediaUrls: string[];
  firstComment: string | null;
  scheduledFor: Date | null;
  useQueue: boolean;
  issues: { severity: "error" | "warning"; platform: string; message: string }[];
  createdByName: string | null;
  createdAt: Date;
  decidedByName: string | null;
  decidedAt: Date | null;
  rejectReason: string | null;
  error: string | null;
  zernioPostId: string | null;
};

export type OutputType = {
  drafts: DraftItem[];
  counts: Record<"draft" | "pending_approval" | "scheduled" | "failed" | "rejected" | "cancelled", number>;
};

export const getDraftList = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const validated = schema.parse(params);
  const query = new URLSearchParams({ status: validated.status, brand: validated.brand });
  const result = await fetch(`/_api/drafts/list?${query.toString()}`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};