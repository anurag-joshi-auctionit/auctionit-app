import type { BadgeColorPreset } from "@/components/ui/badge";

export type RaStageKey = "rfi" | "rfp" | "rfq";

export const RA_STAGE_LABELS: Record<RaStageKey, string> = {
  rfi: "RFI",
  rfp: "RFP",
  rfq: "RFQ",
};

/** Stage identity colours, one per stage, kept far apart in hue (blue 226deg,
 * purple 263deg, emerald 163deg) so the three stages stay distinct in both themes.
 * Kept in step with the admin app's AUCTION_STAGE_COLORS. */
export const RA_STAGE_COLORS: Record<RaStageKey, BadgeColorPreset> = {
  rfi: "blue",
  rfp: "purple",
  rfq: "emerald",
};

/** Tolerant lookup for backend-supplied stage strings (e.g. "RFQ"); grey when unknown. */
export function raStageBadgeColor(key: string): BadgeColorPreset {
  const normalised = key.trim().toLowerCase() as RaStageKey;
  return RA_STAGE_COLORS[normalised] ?? "grey";
}

export const RA_STAGE_FULL_LABELS: Record<RaStageKey, string> = {
  rfi: "Request for Information (RFI)",
  rfp: "Request for Proposal (RFP)",
  rfq: "Request for Quotation (RFQ)",
};

export type RaStageResponseStatus = "invited" | "draft" | "submitted";
export type RaStageStatus = "draft" | "published" | "closed";

export type MyRaStageInvitation = {
  stageKey: RaStageKey;
  status: RaStageResponseStatus;
  isShortlisted: boolean | null;
  rejectionReason: string | null;
};

export type RaStageAnswerType =
  | "short_text"
  | "long_text"
  | "number"
  | "date"
  | "single_choice"
  | "multiple_choice"
  | "file_upload";

/** Fallback for a file whose type has no limit in the payload. Mirrors the API's
 * DEFAULT_MAX_FILE_SIZE_MB. */
export const DEFAULT_MAX_FILE_SIZE_MB = 10;

export type RaStageQuestion = {
  id: string;
  question: string;
  answerType: RaStageAnswerType;
  weight: number;
  required: boolean;
  options: { value: string }[];
  fileUpload: {
    allowedFileTypes: string[];
    /** The question's own cap, if any. Already folded into `maxFileSizeMbByType`. */
    maxFileSizeMb: number | null;
    /**
     * Limit in MB per allowed file type, resolved by the API from the Masters
     * setting and the question's cap. The API enforces the same numbers.
     */
    maxFileSizeMbByType: Record<string, number>;
  };
};

/** A file stored against a file_upload answer. */
export type RaStageFileAnswer = {
  /** The bidder's own filename — never the UUID storage name. */
  fileName: string;
  /** Presigned download URL, valid for one hour. */
  url: string;
};

export type RaStageAnswerValue = string | string[] | RaStageFileAnswer[] | null;

/** Narrows an answer to the file-upload shape. */
export function isFileAnswer(
  value: RaStageAnswerValue | undefined,
): value is RaStageFileAnswer[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    typeof value[0] === "object" &&
    value[0] !== null
  );
}

export type RfqLot = {
  lotId: number;
  lotNumber: string | null;
  materialName: string | null;
  quantity: string | null;
  uom: string | null;
  maxPrice: string | null;
  quotedAmount: string | null;
};

/** Present while the admin has reopened this response for the bidder. */
export type RaStageReopen = {
  reopenedAt: string;
  reopenUntil: string;
  reason: string | null;
  /** When the submission that stands if the bidder does nothing was made. */
  submittedAt: string | null;
};

export type MyRaStageDetail = {
  stageKey: RaStageKey;
  stageStatus: RaStageStatus;
  auctionNumber: string | null;
  clientId: number;
  clientName: string | null;
  startsAt: string | null;
  endsAt: string | null;
  responseStatus: RaStageResponseStatus;
  isShortlisted: boolean | null;
  rejectionReason: string | null;
  reopen: RaStageReopen | null;
  questions: RaStageQuestion[];
  answers: Record<string, RaStageAnswerValue>;
  lots: RfqLot[];
};

/** Non-file answers only — file answers are sent as multipart file fields. */
export type RaStageAnswerDraft = Record<string, string | string[] | undefined>;
