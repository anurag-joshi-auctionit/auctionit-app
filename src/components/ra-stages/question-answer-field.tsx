import { useRef } from "react";
import { Button, Checkbox, DatePicker, Input, Textarea } from "@/components/ui";
import { RadioGroup, RadioGroupItem } from "@/components/ui";
import { BidderRaStagesValidationMessages } from "@/messages/bidder-ra-stages/messages";
import {
  DEFAULT_MAX_FILE_SIZE_MB,
  type RaStageFileAnswer,
  type RaStageQuestion,
} from "@/lib/ra-stages/types";

const FILE_TYPE_LABEL: Record<string, string> = {
  pdf: "PDF",
  word: "Word",
  excel_csv: "Excel / CSV",
  images: "Images",
  video: "Video",
  zip: "ZIP",
  text: "Text",
};

const ACCEPT_BY_FILE_TYPE: Record<string, string> = {
  pdf: ".pdf",
  word: ".doc,.docx",
  excel_csv: ".xls,.xlsx,.csv",
  images: ".jpg,.jpeg,.png,.webp",
  video: ".mp4,.mov,.avi",
  zip: ".zip",
  text: ".txt",
};

function fileAccept(allowedFileTypes: string[]): string | undefined {
  if (allowedFileTypes.length === 0) return undefined;
  return allowedFileTypes.map((t) => ACCEPT_BY_FILE_TYPE[t] ?? "").filter(Boolean).join(",");
}

/** The limit actually enforced by the API when the question leaves it blank. */
function effectiveMaxFileSizeMb(question: RaStageQuestion): number {
  return question.fileUpload.maxFileSizeMb ?? DEFAULT_MAX_FILE_SIZE_MB;
}

function acceptedTypesLabel(allowedFileTypes: string[]): string {
  if (allowedFileTypes.length === 0) return "Any file type";
  return allowedFileTypes.map((t) => FILE_TYPE_LABEL[t] ?? t).join(", ");
}

function fileHelpText(question: RaStageQuestion): string {
  const { allowedFileTypes } = question.fileUpload;
  // The size is always shown: a blank limit still has one, and a bidder who is
  // not told it only finds out by having an upload rejected.
  return `Accepted: ${acceptedTypesLabel(allowedFileTypes)} · up to ${effectiveMaxFileSizeMb(question)} MB`;
}

/** Extensions this question accepts, lowercase and without the dot. */
function allowedExtensions(allowedFileTypes: string[]): string[] | null {
  if (allowedFileTypes.length === 0) return null;
  const extensions = allowedFileTypes.flatMap((t) =>
    (ACCEPT_BY_FILE_TYPE[t] ?? "")
      .split(",")
      .map((e) => e.trim().replace(/^\./, "").toLowerCase())
      .filter(Boolean),
  );
  return extensions.length > 0 ? extensions : null;
}

/**
 * Rejects a file before it is ever held or uploaded, so an oversized pick costs
 * the bidder nothing. Returns the message to show, or null when the file is fine.
 */
function validateSelectedFile(question: RaStageQuestion, file: File): string | null {
  if (file.size === 0) return BidderRaStagesValidationMessages.FILE_EMPTY;

  const allowed = allowedExtensions(question.fileUpload.allowedFileTypes);
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (allowed && !allowed.includes(extension)) {
    return BidderRaStagesValidationMessages.FILE_TYPE_NOT_ALLOWED_DETAIL(
      acceptedTypesLabel(question.fileUpload.allowedFileTypes),
    );
  }

  const limitMb = effectiveMaxFileSizeMb(question);
  if (file.size > limitMb * 1024 * 1024) {
    return BidderRaStagesValidationMessages.FILE_TOO_LARGE_DETAIL(
      (file.size / (1024 * 1024)).toFixed(1),
      limitMb,
    );
  }
  return null;
}

type Props = {
  question: RaStageQuestion;
  value: string | string[] | undefined;
  onChange: (value: string | string[]) => void;
  file: File | null;
  onFileChange: (file: File | null) => void;
  /** Files already stored against this question from an earlier save. */
  existingFiles?: RaStageFileAnswer[];
  /** Validation message for this field, or null when it is valid. */
  error?: string | null;
  onError?: (message: string | null) => void;
  disabled?: boolean;
};

export function QuestionAnswerField({
  question,
  value,
  onChange,
  file,
  onFileChange,
  existingFiles,
  error,
  onError,
  disabled,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  switch (question.answerType) {
    case "short_text":
      return (
        <Input
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          required={question.required}
        />
      );

    case "long_text":
      return (
        <Textarea
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          required={question.required}
        />
      );

    case "number":
      return (
        <Input
          type="number"
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          required={question.required}
        />
      );

    case "date":
      return (
        <div className="max-w-xs">
          <DatePicker
            value={(value as string) ?? ""}
            onChange={onChange}
            disabled={disabled}
          />
        </div>
      );

    case "single_choice":
      return (
        <RadioGroup
          value={(value as string) ?? ""}
          onValueChange={onChange}
          disabled={disabled}
        >
          {question.options.map((opt) => (
            <label key={opt.value} className="flex items-center gap-2 text-sm">
              <RadioGroupItem value={opt.value} />
              {opt.value}
            </label>
          ))}
        </RadioGroup>
      );

    case "multiple_choice": {
      const selected = Array.isArray(value) ? value : [];
      return (
        <div className="space-y-2">
          {question.options.map((opt) => {
            const checked = selected.includes(opt.value);
            return (
              <label key={opt.value} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={checked}
                  disabled={disabled}
                  onCheckedChange={(next) => {
                    const nextSelected = next
                      ? [...selected, opt.value]
                      : selected.filter((v) => v !== opt.value);
                    onChange(nextSelected);
                  }}
                />
                {opt.value}
              </label>
            );
          })}
        </div>
      );
    }

    case "file_upload": {
      const stored = existingFiles ?? [];
      return (
        <div className="space-y-1.5">
          <p className="text-muted-foreground text-xs">{fileHelpText(question)}</p>
          <Input
            ref={fileInputRef}
            type="file"
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            className={
              error ? "border-destructive focus-visible:ring-destructive" : undefined
            }
            accept={fileAccept(question.fileUpload.allowedFileTypes)}
            onChange={(e) => {
              const selected = e.target.files?.[0] ?? null;
              if (!selected) {
                onError?.(null);
                onFileChange(null);
                return;
              }
              const message = validateSelectedFile(question, selected);
              if (message) {
                // Never hold an invalid file: clearing the input keeps what the
                // bidder sees in step with what would actually be uploaded.
                if (fileInputRef.current) fileInputRef.current.value = "";
                onError?.(message);
                onFileChange(null);
                return;
              }
              onError?.(null);
              onFileChange(selected);
            }}
          />
          {error ? <p className="text-destructive text-xs">{error}</p> : null}
          {!error && !file && stored.length > 0 ? (
            <p className="text-muted-foreground text-xs">
              Saved:{" "}
              {stored.map((f, i) => (
                <span key={f.url || f.fileName}>
                  {i > 0 ? ", " : null}
                  <Button
                    variant="link"
                    href={f.url}
                    target="_blank"
                    rel="noreferrer"
                    className="h-auto p-0 text-xs"
                  >
                    {f.fileName}
                  </Button>
                </span>
              ))}
              . Choosing a new file replaces it.
            </p>
          ) : null}
        </div>
      );
    }

    default:
      return null;
  }
}
