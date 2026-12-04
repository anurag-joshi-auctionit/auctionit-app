import {
  BidderRaStagesReopenMessages,
  BidderRaStagesStatusMessages,
} from "@/messages/bidder-ra-stages/messages";
import { ApiError } from "@/shared";
import {
  Badge,
  Button,
  DataPanelError,
  DataTableColumnHeader,
  InputCurrency,
  ListDataTable,
  PageHeader,
  Skeleton,
  formatCurrency,
  formatDateTime,
  toast,
  type ColumnDef,
} from "@/components/ui";
import { Edit05, Loading01, RefreshCcw01, Save01 } from "@untitledui/icons";
import React, { useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { QuestionAnswerField } from "@/components/ra-stages/question-answer-field";
import { SubmittedAnswer } from "@/components/ra-stages/submitted-answer";
import {
  useMyRaStageQuery,
  useSaveDraftRaStageResponseMutation,
  useSubmitRaStageResponseMutation,
} from "@/lib/ra-stages/queries";
import {
  RA_STAGE_FULL_LABELS,
  isFileAnswer,
  type RaStageAnswerDraft,
  type RaStageAnswerType,
  type RaStageFileAnswer,
  type RaStageKey,
  type RfqLot,
} from "@/lib/ra-stages/types";

const STAGE_KEYS: RaStageKey[] = ["rfi", "rfp", "rfq"];

const RESPONSE_STATUS_LABEL: Record<string, string> = {
  invited: "Invited",
  draft: "Draft",
  submitted: "Submitted",
};

const ANSWER_TYPE_LABEL: Record<RaStageAnswerType, string> = {
  short_text: "Single Line Text",
  long_text: "Multi Line Text",
  number: "Number",
  date: "Date",
  single_choice: "Single Choice",
  multiple_choice: "Multiple Choice",
  file_upload: "File Upload",
};

function QuoteCellInput({
  lot,
  isBusy,
  stageOpen,
  lotQuotesRef,
  setLotQuotes,
}: {
  lot: RfqLot;
  isBusy: boolean;
  stageOpen: boolean;
  lotQuotesRef: React.RefObject<Record<number, string>>;
  setLotQuotes: React.Dispatch<React.SetStateAction<Record<number, string>>>;
}) {
  const [value, setValue] = useState<number | null>(() => {
    const v = lotQuotesRef.current[lot.lotId];
    return v != null ? Number(v) : null;
  });
  const maxPrice = lot.maxPrice != null ? Number(lot.maxPrice) : null;
  const exceedsMax = value != null && maxPrice != null && value > maxPrice;
  return (
    <div className="space-y-1">
      <InputCurrency
        allowEmptyAsZero={false}
        value={value}
        onChange={(val) => {
          setValue(val);
          setLotQuotes((prev) => ({
            ...prev,
            [lot.lotId]: val != null ? String(val) : "",
          }));
        }}
        disabled={isBusy || !stageOpen}
        className={`h-8 max-w-xs tabular-nums${exceedsMax ? " border-destructive focus-visible:ring-destructive" : ""}`}
        autoComplete="off"
      />
      {exceedsMax ? (
        <p className="text-destructive text-xs">Cannot exceed Max. Price</p>
      ) : null}
    </div>
  );
}

function RfqLotsTable({
  lots,
  isSubmitted,
  stageOpen,
  isBusy,
  lotQuotes,
  setLotQuotes,
}: {
  lots: RfqLot[];
  isSubmitted: boolean;
  stageOpen: boolean;
  isBusy: boolean;
  lotQuotes: Record<number, string>;
  setLotQuotes: React.Dispatch<React.SetStateAction<Record<number, string>>>;
}) {
  // Ref so QuoteCellInput can read the current value at mount without
  // pulling lotQuotes into useMemo deps (which would recompute columns on every keystroke).
  const lotQuotesRef = useRef(lotQuotes);
  lotQuotesRef.current = lotQuotes;

  const columns = useMemo<ColumnDef<RfqLot>[]>(
    () => [
      {
        accessorKey: "lotNumber",
        header: "Lot No.",
        cell: ({ row }) => (
          <span className="font-medium">
            {row.original.lotNumber ?? `#${row.original.lotId}`}
          </span>
        ),
        enableSorting: false,
        enableHiding: false,
      },
      {
        accessorKey: "quantity",
        header: "Quantity",
        meta: { label: "Quantity" },
        cell: ({ row }) => row.original.quantity ?? "—",
        enableSorting: false,
      },
      {
        accessorKey: "uom",
        header: "UOM",
        meta: { label: "UOM" },
        cell: ({ row }) => row.original.uom ?? "—",
        enableSorting: false,
      },
      {
        accessorKey: "maxPrice",
        header: "Max. Price",
        meta: { label: "Max. Price" },
        cell: ({ row }) =>
          row.original.maxPrice != null
            ? formatCurrency(Number(row.original.maxPrice))
            : "—",
        enableSorting: false,
      },
      {
        id: "quote",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title="Your Quote"
            helpMessage="Your quote must be ≤ the Max. Price for each lot."
          />
        ),
        enableHiding: false,
        cell: ({ row }) => {
          const lot = row.original;
          if (isSubmitted) {
            return (
              <span className="font-medium tabular-nums">
                {lot.quotedAmount != null
                  ? formatCurrency(Number(lot.quotedAmount))
                  : "—"}
              </span>
            );
          }
          return (
            <QuoteCellInput
              lot={lot}
              isBusy={isBusy}
              stageOpen={stageOpen}
              lotQuotesRef={lotQuotesRef}
              setLotQuotes={setLotQuotes}
            />
          );
        },
        enableSorting: false,
      },
    ],
    [isSubmitted, stageOpen, isBusy, setLotQuotes, lotQuotesRef],
  );

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">Lot-wise Quotations</h3>
      <ListDataTable
        columns={columns}
        data={lots}
        getRowId={(row) => String(row.lotId)}
        showPagination
        showColumnToggle={false}
      />
    </div>
  );
}

export function RaStageResponsePageBidder() {
  const { stageKey: stageKeyParam } = useParams();
  const location = useLocation();

  const auctionId = Number(
    (location.state as { auctionId?: unknown } | null)?.auctionId,
  );
  const validAuctionId = Number.isInteger(auctionId) && auctionId > 0;
  const stageKey = STAGE_KEYS.includes(stageKeyParam as RaStageKey)
    ? (stageKeyParam as RaStageKey)
    : undefined;

  const query = useMyRaStageQuery(
    validAuctionId ? auctionId : undefined,
    stageKey,
  );
  const submitMutation = useSubmitRaStageResponseMutation(
    auctionId,
    stageKey ?? "rfi",
  );
  const draftMutation = useSaveDraftRaStageResponseMutation(
    auctionId,
    stageKey ?? "rfi",
  );

  const [answers, setAnswers] = useState<RaStageAnswerDraft>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [fileErrors, setFileErrors] = useState<Record<string, string | null>>({});
  const [lotQuotes, setLotQuotes] = useState<Record<number, string>>({});
  const [hydrated, setHydrated] = useState(false);

  const detail = query.data;

  if (detail && !hydrated) {
    const initial: RaStageAnswerDraft = {};
    for (const [questionId, value] of Object.entries(detail.answers)) {
      // File answers stay on `detail`; the draft state carries text only.
      if (value != null && !isFileAnswer(value)) {
        initial[questionId] = value as string | string[];
      }
    }
    setAnswers(initial);

    const initialQuotes: Record<number, string> = {};
    for (const lot of detail.lots) {
      if (lot.quotedAmount != null) initialQuotes[lot.lotId] = lot.quotedAmount;
    }
    setLotQuotes(initialQuotes);

    setHydrated(true);
  }

  if (!validAuctionId || !stageKey) {
    return (
      <div className="p-4">
        <DataPanelError
          title="Invalid link"
          message="This stage link is invalid."
        />
      </div>
    );
  }

  const stageLabel = RA_STAGE_FULL_LABELS[stageKey];

  const handleSaveDraft = () => {
    draftMutation.mutate({ answers, files, lotQuotes });
  };

  const handleSubmit = () => {
    if (!detail) return;
    submitMutation.mutate(
      { answers, files, lotQuotes },
      {
        onSuccess: () => {
          void query.refetch();
        },
        onError: (err) => {
          const body =
            err instanceof ApiError
              ? (err.body as { error?: string } | null)
              : null;
          toast.error(body?.error ?? "Failed to submit response.");
        },
      },
    );
  };

  const isBusy = submitMutation.isPending || draftMutation.isPending;
  // An admin reopen lets this bidder write even though the stage window is shut.
  const isReopened = detail?.reopen != null;
  const canWrite =
    detail != null &&
    detail.responseStatus !== "submitted" &&
    (detail.stageStatus === "published" || isReopened);
  // An invalid pick is never held in state, so saving with one would silently
  // drop it — block both actions until the bidder resolves it.
  const hasFileError = Object.values(fileErrors).some((message) => message != null);

  return (
    <div className="space-y-6 p-4">
      <PageHeader
        title={stageLabel}
        description={undefined}
        actions={
          canWrite ? (
            <div className="flex flex-wrap gap-3">
              <Button onClick={handleSaveDraft} disabled={isBusy || hasFileError}>
                {draftMutation.isPending ? (
                  <Loading01 className="size-4 animate-spin" />
                ) : (
                  <Edit05 className="size-4" />
                )}
                Save Draft
              </Button>
              <Button onClick={handleSubmit} disabled={isBusy || hasFileError}>
                {submitMutation.isPending ? (
                  <Loading01 className="size-4 animate-spin" />
                ) : (
                  <Save01 className="size-4" />
                )}
                {isReopened ? "Resubmit Response" : "Submit Response"}
              </Button>
            </div>
          ) : undefined
        }
      />

      {detail?.reopen ? (
        <div className="border-purple-foreground/20 bg-purple-background text-purple-foreground flex gap-3 rounded-lg border p-4">
          <RefreshCcw01 className="mt-0.5 size-5 shrink-0" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold">
              {BidderRaStagesReopenMessages.BANNER_TITLE(stageLabel)}
            </p>
            <p>
              {BidderRaStagesReopenMessages.BANNER_BODY(
                formatDateTime(detail.reopen.reopenUntil) ?? detail.reopen.reopenUntil,
                detail.reopen.submittedAt
                  ? (formatDateTime(detail.reopen.submittedAt) ?? detail.reopen.submittedAt)
                  : null,
              )}
            </p>
            {detail.reopen.reason ? (
              <p>{BidderRaStagesReopenMessages.BANNER_REASON(detail.reopen.reason)}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {query.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : query.isError || !detail ? (
        <DataPanelError
          title="Could not load this stage"
          message={
            query.error instanceof Error
              ? query.error.message
              : "Please try again."
          }
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div className="space-y-6">
          {/* Information card */}
          <div className="space-y-3">
            <h3 className="text-lg font-semibold">Stage Details</h3>
            <div className="border-border bg-muted/50 rounded-lg border p-4">
              <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                <div>
                  <p className="text-muted-foreground text-xs">Client</p>
                  <p className="font-medium">{detail.clientName ?? "—"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">
                    Auction Number
                  </p>
                  <p className="text-sm">{detail.auctionNumber ?? "—"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Starts At</p>
                  <p className="text-sm">
                    {formatDateTime(detail.startsAt) ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Ends At</p>
                  <p className="text-sm">
                    {formatDateTime(detail.endsAt) ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">
                    Response Status
                  </p>
                  <div className="mt-0.5">
                    <Badge
                      color={
                        isReopened
                          ? "purple"
                          : detail.responseStatus === "submitted"
                          ? "green"
                          : detail.responseStatus === "draft"
                            ? "yellow"
                            : "blue"
                      }
                    >
                      {isReopened
                        ? BidderRaStagesReopenMessages.BADGE
                        : RESPONSE_STATUS_LABEL[detail.responseStatus]}
                    </Badge>
                  </div>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">
                    Review Status
                  </p>
                  <div className="mt-0.5">
                    {detail.responseStatus !== "submitted" ? (
                      <span className="text-muted-foreground text-sm">—</span>
                    ) : detail.isShortlisted === true ? (
                      <Badge color="green">
                        {BidderRaStagesStatusMessages.SHORTLISTED}
                      </Badge>
                    ) : detail.isShortlisted === false ? (
                      <Badge color="red">
                        {BidderRaStagesStatusMessages.REJECTED}
                      </Badge>
                    ) : (
                      <Badge color="yellow">
                        {BidderRaStagesStatusMessages.UNDER_REVIEW}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Stage not open */}
          {detail.responseStatus !== "submitted" &&
          detail.stageStatus !== "published" &&
          !isReopened ? (
            <DataPanelError
              title="Stage not open"
              message={
                detail.stageStatus === "draft"
                  ? BidderRaStagesStatusMessages.STAGE_NOT_YET_OPEN
                  : BidderRaStagesStatusMessages.STAGE_CLOSED
              }
            />
          ) : null}

          {/* Lot quotes (RFQ only) */}
          {stageKey === "rfq" && detail.lots.length > 0 ? (
            <RfqLotsTable
              lots={detail.lots}
              isSubmitted={detail.responseStatus === "submitted"}
              stageOpen={detail.stageStatus === "published" || isReopened}
              isBusy={isBusy}
              lotQuotes={lotQuotes}
              setLotQuotes={setLotQuotes}
            />
          ) : null}

          {/* Questions (RFI and RFP only) */}
          {stageKey !== "rfq" && detail.questions.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">Questions</h3>
              </div>
              {detail.responseStatus === "submitted" ? (
                <div className="space-y-4">
                  {detail.questions.map((q, i) => (
                    <div key={q.id} className="space-y-1 mb-6">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-muted-foreground text-sm font-medium">
                          {i + 1}.
                        </span>
                        <p className="text-sm font-medium">{q.question}</p>
                        <Badge color="blue">
                          {ANSWER_TYPE_LABEL[q.answerType]}
                        </Badge>
                        {q.required ? (
                          <Badge color="yellow">Required</Badge>
                        ) : null}
                      </div>
                      <SubmittedAnswer value={detail.answers[q.id] ?? null} />
                    </div>
                  ))}
                </div>
              ) : detail.stageStatus === "published" || isReopened ? (
                <div className="space-y-4">
                  {detail.questions.map((q, i) => (
                    <div key={q.id} className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-muted-foreground text-sm font-medium">
                          {i + 1}.
                        </span>
                        <p className="text-sm font-medium">{q.question}</p>
                        <Badge color="blue">
                          {ANSWER_TYPE_LABEL[q.answerType]}
                        </Badge>
                        {q.required ? (
                          <Badge color="yellow">Required</Badge>
                        ) : null}
                      </div>
                      <div className="pl-5">
                        <QuestionAnswerField
                          question={q}
                          value={answers[q.id]}
                          onChange={(value) =>
                            setAnswers((prev) => ({ ...prev, [q.id]: value }))
                          }
                          file={files[q.id] ?? null}
                          onFileChange={(file) =>
                            setFiles((prev) => ({ ...prev, [q.id]: file }))
                          }
                          existingFiles={
                            isFileAnswer(detail.answers[q.id])
                              ? (detail.answers[q.id] as RaStageFileAnswer[])
                              : undefined
                          }
                          error={fileErrors[q.id] ?? null}
                          onError={(message) =>
                            setFileErrors((prev) => ({ ...prev, [q.id]: message }))
                          }
                          disabled={isBusy}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
