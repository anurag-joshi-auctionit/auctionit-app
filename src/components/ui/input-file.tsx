import * as React from "react";
import { FileAttachment01, UploadCloud01, XClose } from "@untitledui/icons";

import { cn } from "@/lib/ui/utils";
// This app has no lib/file-upload.ts; formatBytes lives in the upload hook.
// Only line that differs from the auctionit-admin copy of this file.
import { formatBytes } from "@/hooks/use-file-upload";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "./attachment";
import { Spinner } from "./spinner";

/*
 * File picker built from the presentational `attachment` primitives, the same
 * way input-url / input-search / input-password are built from `input-group`.
 *
 * The card IS the field: empty it renders as a dashed "idle" attachment showing
 * the hint, and a pick turns it into a solid card with the name, size and a
 * remove action. Call sites therefore drop their separate hint <p>, their
 * `{file.name}` <p> and their input-reset hack.
 *
 * Validation stays with the caller (per AGENTS.md): pass `error` already
 * resolved from a messages constant. Only `label` and `clearLabel` are inline
 * here, both being button/UI chrome.
 */

type InputFileBaseProps = Omit<
  React.ComponentProps<"input">,
  | "type"
  | "value"
  | "defaultValue"
  | "onChange"
  | "multiple"
  | "required"
  | "size"
  | "children"
> & {
  /** Shown while nothing is picked. Pass a constant from src/messages. */
  hint?: React.ReactNode;
  /** Turns the card destructive and replaces the description. From src/messages. */
  error?: React.ReactNode;
  /** Swaps the icon for a spinner and shimmers the title. */
  uploading?: boolean;
  /** Title of the empty card. */
  label?: string;
  /** Accessible name of the remove button. */
  clearLabel?: string;
  /** Set false to hide the remove button. */
  clearable?: boolean;
  /**
   * Rendered as `aria-required` only. A native `required` on an sr-only control
   * makes Chrome abort submit with "an invalid form control is not focusable";
   * every form here validates through Zod/react-hook-form instead.
   */
  required?: boolean;
  className?: string;
};

type InputFileSingleProps = InputFileBaseProps & {
  multiple?: false;
  /** Omit for uncontrolled; `null` means controlled-and-empty. */
  value?: File | null;
  onChange?: (file: File | null) => void;
};

type InputFileMultipleProps = InputFileBaseProps & {
  multiple: true;
  value?: File[] | null;
  onChange?: (files: File[]) => void;
};

type InputFileProps = InputFileSingleProps | InputFileMultipleProps;

const NO_FILES: File[] = [];

const InputFile = React.forwardRef<HTMLInputElement, InputFileProps>(
  function InputFile(
    {
      value,
      onChange,
      multiple,
      hint,
      error,
      uploading = false,
      label = "Choose file",
      clearLabel = "Remove file",
      clearable = true,
      disabled,
      required,
      className,
      ...props
    },
    ref,
  ) {
    const inputRef = React.useRef<HTMLInputElement>(null);
    // Forward the real control so RHF's field.ref (and any caller) lands on the
    // input, while we keep our own handle for click()/value resets.
    React.useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

    const isControlled = value !== undefined;
    const [internalFiles, setInternalFiles] = React.useState<File[]>(NO_FILES);

    const files = React.useMemo<File[]>(() => {
      if (!isControlled) return internalFiles;
      if (!value) return NO_FILES;
      return Array.isArray(value) ? value : [value];
    }, [isControlled, internalFiles, value]);

    const emit = React.useCallback(
      (next: File[]) => {
        if (!isControlled) setInternalFiles(next);
        // The props union keeps `multiple` and `onChange` in step, but TS loses
        // that correlation once props are destructured — hence the casts.
        if (multiple) {
          (onChange as InputFileMultipleProps["onChange"])?.(next);
        } else {
          (onChange as InputFileSingleProps["onChange"])?.(next[0] ?? null);
        }
      },
      [isControlled, multiple, onChange],
    );

    const interactive = !disabled && !uploading;

    const openPicker = React.useCallback(() => {
      if (!interactive) return;
      inputRef.current?.click();
    }, [interactive]);

    function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
      const picked = Array.from(event.currentTarget.files ?? []);
      // Hand the DOM control back an empty value every time, so re-picking the
      // SAME file fires `change` again (the native control suppresses it when
      // its value is unchanged). Assigning .value programmatically does not
      // fire another change, so this cannot loop. The visible name comes from
      // React state, so the DOM value is never read back.
      event.currentTarget.value = "";
      // A cancelled dialog fires `cancel`, not `change`; treat any empty change
      // as spurious rather than letting it wipe a valid selection.
      if (picked.length === 0) return;
      emit(multiple ? picked : picked.slice(0, 1));
    }

    function clearAll() {
      emit(NO_FILES);
      inputRef.current?.focus({ preventScroll: true });
    }

    function removeAt(index: number) {
      emit(files.filter((_, i) => i !== index));
      inputRef.current?.focus({ preventScroll: true });
    }

    // FormControl injects aria-invalid when the RHF field errors, in which case
    // the message itself is usually rendered by <FormMessage/>. Fold it in so
    // the card still turns destructive.
    const invalid =
      props["aria-invalid"] === true || props["aria-invalid"] === "true";

    // Written after {...props} so FormControl's injected data-slot="form-control"
    // cannot overwrite it.
    const control = (
      <input
        {...props}
        ref={inputRef}
        type="file"
        multiple={multiple}
        disabled={disabled || uploading}
        aria-required={required || undefined}
        // Never `hidden`/`display:none`: that drops the input from the tab order.
        // sr-only clips it to 1px yet leaves it focusable, so it stays the single
        // tab stop and lights Attachment's focus-within ring.
        className="sr-only"
        onChange={handleChange}
        data-slot="input-file-control"
      />
    );

    function removeButton(onRemove: () => void) {
      if (!clearable || !interactive) return null;
      return (
        <AttachmentActions>
          {/* No `tooltip` prop — a disabled Button with one is wrapped in a
              <span tabIndex={0}>, which would break the card's has-[>button]
              selectors and add a stray tab stop. */}
          <AttachmentAction
            aria-label={clearLabel}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onRemove();
            }}
          >
            <XClose />
          </AttachmentAction>
        </AttachmentActions>
      );
    }

    /** The card that owns the hidden input and opens the picker when clicked. */
    function pickerCard(file: File | null, cardClassName?: string) {
      const state = uploading
        ? "uploading"
        : error || invalid
          ? "error"
          : file
            ? "done"
            : "idle";
      const description = error ?? (file ? formatBytes(file.size) : hint);

      return (
        <Attachment
          state={state}
          className={cn(
            "w-full",
            interactive && "cursor-pointer",
            disabled && "opacity-60",
            cardClassName,
          )}
        >
          <AttachmentMedia>
            {uploading ? (
              <Spinner />
            ) : file ? (
              <FileAttachment01 />
            ) : (
              <UploadCloud01 />
            )}
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>{file ? file.name : label}</AttachmentTitle>
            {description ? (
              <AttachmentDescription>{description}</AttachmentDescription>
            ) : null}
          </AttachmentContent>
          {file ? removeButton(clearAll) : null}
          {/* Decorative twin of the real control: the sr-only input is the tab
              stop and the only node AT announces, so this is removed from both
              the a11y tree and the tab order. onClick lives here and never on
              <Attachment>, so the click that input.click() bubbles up has no
              handler to re-fire — no recursion guard needed. */}
          {interactive ? (
            <AttachmentTrigger
              aria-hidden="true"
              tabIndex={-1}
              onClick={openPicker}
            />
          ) : null}
          {control}
        </Attachment>
      );
    }

    if (!multiple) {
      return pickerCard(files[0] ?? null, className);
    }

    return (
      <div className={cn("flex w-full flex-col gap-2", className)}>
        {files.map((file, index) => (
          <Attachment
            key={`${file.name}-${file.size}-${index}`}
            state={uploading ? "uploading" : "done"}
            className={cn("w-full", disabled && "opacity-60")}
          >
            <AttachmentMedia>
              {uploading ? <Spinner /> : <FileAttachment01 />}
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>{file.name}</AttachmentTitle>
              <AttachmentDescription>
                {formatBytes(file.size)}
              </AttachmentDescription>
            </AttachmentContent>
            {removeButton(() => removeAt(index))}
          </Attachment>
        ))}
        {pickerCard(null)}
      </div>
    );
  },
);

InputFile.displayName = "InputFile";

export { InputFile };
export type { InputFileProps };
