import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postCreateDrafts, type InputType as CreateInput } from "../endpoints/drafts/create_POST.schema";
import { postUpdateDraft, type InputType as UpdateInput } from "../endpoints/drafts/update_POST.schema";
import { postDecideDrafts, type InputType as DecideInput } from "../endpoints/drafts/decide_POST.schema";

// Every draft change refreshes the queues, the calendar and the dashboard.
export function useDraftMutations() {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["drafts"] }),
      queryClient.invalidateQueries({ queryKey: ["calendar"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
  const create = useMutation({ mutationFn: (input: CreateInput) => postCreateDrafts(input), onSettled: refresh });
  const update = useMutation({ mutationFn: (input: UpdateInput) => postUpdateDraft(input), onSettled: refresh });
  const decide = useMutation({ mutationFn: (input: DecideInput) => postDecideDrafts(input), onSettled: refresh });
  return { create, update, decide };
}