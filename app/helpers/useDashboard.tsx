import { useQuery } from "@tanstack/react-query";
import { getDashboard } from "../endpoints/dashboard_GET.schema";

export function useDashboard(params: { brand: string; days: 7 | 30 | 90 }) {
  return useQuery({
    queryKey: ["dashboard", params.brand, params.days],
    queryFn: () => getDashboard(params),
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });
}