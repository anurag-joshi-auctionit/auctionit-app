import { Badge } from "@/components/ui";
import { auctionTypeLabel } from "@/lib/auction-type";

export function AuctionTypeBadge({
  type,
}: {
  type: string | null | undefined;
}) {
  const label = auctionTypeLabel(type);
  if (!label) return null;
  return <Badge color="grey">{label}</Badge>;
}

export function AuctionIdBadge({ id }: { id: string | number }) {
  return (
    <Badge color="grey">
      <span className="font-bold">#{id}</span>
    </Badge>
  );
}
