import { z } from "zod";
import superjson from "superjson";

export const draftInput = z.object({
  brandSlug: z.string().min(1).max(40),
  accountIds: z.array(z.string().min(1).max(60)).max(20),
  content: z.string().max(10000),
  customContent: z.array(z.object({ accountId: z.string().max(60), content: z.string().max(10000) })).max(20).default([]),
  mediaUrls: z.array(z.url({ protocol: /^https$/ })).max(10).default([]),
  firstComment: z.string().max(2200).nullable().default(null),
  scheduledFor: z.date().nullable().default(null),
  useQueue: z.boolean().default(false),
});

export const schema = z.object({
  drafts: z.array(draftInput).min(1).max(200),
  submit: z.boolean(),
  source: z.enum(["composer", "spreadsheet"]),
  batchLabel: z.string().max(120).nullable().default(null),
});

export type InputType = z.input<typeof schema>;

export type OutputType = {
  created: { id: number; status: "draft" | "pending_approval"; errors: number; warnings: number }[];
};

export const postCreateDrafts = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/drafts/create`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};