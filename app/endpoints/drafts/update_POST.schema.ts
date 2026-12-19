import { z } from "zod";
import superjson from "superjson";
import { draftInput } from "./create_POST.schema";

export const schema = draftInput.extend({
  id: z.number().int().positive(),
  submit: z.boolean(),
});

export type InputType = z.input<typeof schema>;

export type OutputType = { id: number; status: "draft" | "pending_approval"; errors: number; warnings: number };

export const postUpdateDraft = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/drafts/update`, {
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