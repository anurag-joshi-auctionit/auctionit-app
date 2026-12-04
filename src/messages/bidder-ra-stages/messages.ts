export const BidderRaStagesErrorMessages = {
  STAGE_NOT_FOUND: "Stage not found.",
  NOT_INVITED: "You are not invited to this stage.",
  ALREADY_SUBMITTED: "You have already submitted this stage.",
  STAGE_NOT_OPEN: "This stage is not currently open for submissions.",
} as const;

export const BidderRaStagesValidationMessages = {
  ALL_REQUIRED_QUESTIONS_MUST_BE_ANSWERED: "Please answer all required questions.",
  FILE_TOO_LARGE: "File exceeds the maximum allowed size.",
  FILE_TYPE_NOT_ALLOWED: "This file type is not allowed for this question.",
  /** Shown against the field as soon as an oversized file is picked. */
  FILE_TOO_LARGE_DETAIL: (sizeMb: string, limitMb: number) =>
    `This file is ${sizeMb} MB: the limit is ${limitMb} MB`,
  FILE_TYPE_NOT_ALLOWED_DETAIL: (types: string) =>
    `This file type is not allowed. Accepted: ${types}`,
  FILE_EMPTY: "This file is empty.",
} as const;

export const BidderRaStagesSuccessMessages = {
  RESPONSE_SUBMITTED: "Response submitted",
  DRAFT_SAVED: "Draft saved",
} as const;

export const BidderRaStagesReopenMessages = {
  BADGE: "Reopened",
  BANNER_TITLE: (stageLabel: string) =>
    `The admin has reopened your ${stageLabel} submission for changes.`,
  BANNER_BODY: (deadline: string, previousSubmittedAt: string | null) =>
    previousSubmittedAt
      ? `Update your response and resubmit by ${deadline}. If you do not resubmit by then, your previous submission (${previousSubmittedAt}) stands.`
      : `Update your response and resubmit by ${deadline}. If you do not resubmit by then, your previous submission stands.`,
  BANNER_REASON: (reason: string) => `Reason: ${reason}`,
} as const;

export const BidderRaStagesStatusMessages = {
  UNDER_REVIEW: "Under Review",
  SHORTLISTED: "Shortlisted",
  REJECTED: "Rejected",
  STAGE_NOT_YET_OPEN: "This stage has not opened yet.",
  STAGE_CLOSED: "This stage is closed.",
} as const;
