import { useQuery } from "@tanstack/react-query";
import { getDraftList, type InputType } from "../endpoints/drafts/list_GET.schema";

export function useDraftList(params: { status: NonNullable<InputType["status"]>; brand: string }) {
  return useQuery({
    queryKey: ["drafts", params.status, params.brand],
    queryFn: () => getDraftList(params),
    placeholderData: (previous) => previous,
  });
}