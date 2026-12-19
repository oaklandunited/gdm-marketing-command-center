import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(100),
  decision: z.enum(["approve", "reject", "cancel"]),
  reason: z.string().max(500).nullable().default(null),
});

export type InputType = z.input<typeof schema>;

export type OutputType = {
  results: { id: number; outcome: "scheduled" | "rejected" | "cancelled" | "blocked" | "failed" | "skipped"; message: string | null }[];
};

export const postDecideDrafts = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/drafts/decide`, {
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