import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postSync } from "../endpoints/sync_POST.schema";

export function useSyncNow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => postSync({}),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });
}