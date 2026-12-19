import superjson from "superjson";

export type ComposerAccount = {
  accountId: string;
  platform: string;
  username: string | null;
};

export type OutputType = {
  brands: {
    slug: string;
    name: string;
    color: string;
    type: "own" | "client";
    status: string;
    linked: boolean;
    accounts: ComposerAccount[];
  }[];
};

export const getComposerOptions = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/composer/options`, { method: "GET", ...init });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};