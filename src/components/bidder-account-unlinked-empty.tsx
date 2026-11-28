import { BidderAccountMessages } from "@/messages/emd/messages";
import { IllustratedEmpty } from "@/components/ui";

type BidderAccountUnlinkedEmptyProps = {
  description: string;
  className?: string;
};

export function BidderAccountUnlinkedEmpty({
  description,
  className,
}: BidderAccountUnlinkedEmptyProps) {
  return (
    <IllustratedEmpty
      title={BidderAccountMessages.UNLINKED_TITLE}
      description={description}
      className={className}
    />
  );
}
