import { useQuery } from "@tanstack/react-query";
import { getCalendar } from "../endpoints/calendar_GET.schema";

export function useCalendar(params: { month: string; brand: string }) {
  return useQuery({
    queryKey: ["calendar", params.month, params.brand],
    queryFn: () => getCalendar(params),
    placeholderData: (previous) => previous,
  });
}