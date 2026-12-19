import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  brand: z.string().min(1).max(40).default("all"),
});

export type InputType = z.input<typeof schema>;

export type CalendarItem = {
  key: string;
  kind: "zernio" | "draft";
  status: string;
  draftId: number | null;
  scheduledFor: Date;
  content: string | null;
  platforms: string[];
  brandName: string;
  brandColor: string;
};

export type OutputType = { items: CalendarItem[] };

export const getCalendar = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const validated = schema.parse(params);
  const query = new URLSearchParams({ month: validated.month, brand: validated.brand });
  const result = await fetch(`/_api/calendar?${query.toString()}`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};