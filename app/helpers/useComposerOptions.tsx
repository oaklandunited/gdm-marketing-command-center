import { useQuery } from "@tanstack/react-query";
import { getComposerOptions } from "../endpoints/composer/options_GET.schema";

export function useComposerOptions() {
  return useQuery({ queryKey: ["composerOptions"], queryFn: () => getComposerOptions(), staleTime: 60_000 });
}