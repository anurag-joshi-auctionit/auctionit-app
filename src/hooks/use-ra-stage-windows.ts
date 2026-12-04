import { useAuth } from "@/shared";
import { useQuery } from "@tanstack/react-query";

import type { RaStageKey } from "@/lib/ra-stages/types";

/** Re-exported so existing importers of this hook keep working. */
export type { RaStageKey };

export type RaStageWindow = {
  auctionId: number;
  auctionNumber: string | null;
  clientName: string | null;
  stageKey: RaStageKey;
  stageStatus: "draft" | "published" | "closed";
  startsAt: string | null;
  endsAt: string | null;
  responseStatus: "invited" | "draft" | "submitted";
  isShortlisted: boolean | null;
  /** Deadline of an active admin reopen; null otherwise. */
  reopenUntil: string | null;
};

export function useRaStageWindows() {
  const { api } = useAuth();
  return useQuery({
    queryKey: ["ra-stage-windows"],
    queryFn: () => api.get<RaStageWindow[]>("/auctions/me/ra-stages"),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
