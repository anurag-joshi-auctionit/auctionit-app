import { ApiTransportMessages } from "@/messages/common/messages";
import { ApiError } from "@/shared";
import type {
  FieldErrors,
  FieldPath,
  FieldValues,
  UseFormReturn,
} from "react-hook-form";
import { toast } from "sonner";
import { assertEnvelopeShape } from "./validation-envelope";

export type ValidationErrorBody = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

/**
 * Prefer an explicit `fieldErrors` map on any status (auth OTP failures are
 * often 401). Fall back to treating 400/409 bodies as validation responses.
 */
const FIELD_ERROR_STATUSES = new Set([400, 409]);

export function getValidationErrorBody(
  err: unknown,
): ValidationErrorBody | null {
  if (!(err instanceof ApiError)) return null;
  const body = err.body as ValidationErrorBody;
  if (body?.fieldErrors) return body;
  if (FIELD_ERROR_STATUSES.has(err.status)) return body ?? null;
  return null;
}

export function applyApiValidationErrors<
  T extends FieldValues,
  TContext = unknown,
  TTransformed extends FieldValues = T,
>(
  form: UseFormReturn<T, TContext, TTransformed>,
  fieldErrors: Record<string, string[]>,
  pathMap?: Record<string, FieldPath<T>>,
) {
  for (const [apiPath, messages] of Object.entries(fieldErrors)) {
    const name = (pathMap?.[apiPath] ?? apiPath) as FieldPath<T>;
    form.setError(name, { type: "server", message: messages[0] ?? "" });
  }
}

/**
 * Whether `setError(formPath)` can actually surface under a field.
 *
 * Walks the WHOLE dotted path, numeric segments indexing arrays. Checking only
 * the first segment - as this did before - meant a server path like
 * `plantLocations.0.panNumber` passed the check on a form whose field is
 * `pan`, got setError'd on a path no FormField renders, and vanished with no
 * toast and no console warning. Returning false here downgrades it to a toast,
 * which is visible.
 *
 * A path that resolves to a composite (e.g. `location`) still counts as known:
 * that is the name the FormField is registered under.
 *
 * NOTE: this file's first ~150 lines are duplicated verbatim in the sibling
 * frontend. Sharing is deliberately off, so any change to this region must land
 * in both repos in the same pull request, with the same diff.
 */
function isKnownFormField<
  T extends FieldValues,
  TContext = unknown,
  TTransformed extends FieldValues = T,
>(
  form: UseFormReturn<T, TContext, TTransformed>,
  formPath: string,
): boolean {
  const segments = formPath.split(".");
  let cursor: unknown = form.getValues();
  for (const segment of segments) {
    if (cursor == null || typeof cursor !== "object") return false;
    if (Array.isArray(cursor)) {
      const index = Number(segment);
      if (!Number.isInteger(index) || index < 0 || index >= cursor.length) return false;
      cursor = cursor[index];
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(cursor, segment)) return false;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return true;
}

const FIELD_ERROR_META = new Set(["type", "message", "types", "ref"]);

/**
 * Collect dotted paths of leaf errors whose `type === "server"`.
 * Walks nested FieldErrors trees (e.g. location.locationId).
 */
export function collectServerErrorPaths(
  errors: FieldErrors<FieldValues>,
  prefix = "",
): string[] {
  const paths: string[] = [];
  for (const [key, value] of Object.entries(errors)) {
    if (value == null || typeof value !== "object") continue;
    const path = prefix ? `${prefix}.${key}` : key;
    const record = value as Record<string, unknown>;

    if (record.type === "server") {
      paths.push(path);
    }

    for (const [childKey, childVal] of Object.entries(record)) {
      if (FIELD_ERROR_META.has(childKey)) continue;
      if (childVal != null && typeof childVal === "object") {
        paths.push(
          ...collectServerErrorPaths(
            { [childKey]: childVal } as FieldErrors<FieldValues>,
            path,
          ),
        );
      }
    }
  }
  return paths;
}

/**
 * Clear only errors previously applied from the API (`type: "server"`).
 * Leaves `manual` / client validation errors alone.
 */
export function clearServerErrors<
  T extends FieldValues,
  TContext = unknown,
  TTransformed extends FieldValues = T,
>(form: UseFormReturn<T, TContext, TTransformed>) {
  const paths = collectServerErrorPaths(
    form.formState.errors as FieldErrors<FieldValues>,
  );
  if (paths.length === 0) return;
  form.clearErrors(...(paths as FieldPath<T>[]));
}

/**
 * `fetch` rejects with a `TypeError` when the request never left the browser —
 * the server is down, DNS failed, the connection dropped — and that message
 * ("Failed to fetch" in Chrome, "NetworkError when attempting to fetch
 * resource." in Firefox, "Load failed" in Safari, "fetch failed" under undici)
 * is not something to show a bidder. The wording is the only way to tell it
 * apart from an ordinary programming `TypeError` thrown inside a submit
 * handler, so anything that does not match keeps its own message.
 *
 * A body-less 5xx needs no handling here: `ApiError` already carries the
 * gateway copy as its message (see `apiErrorMessage` in `shared/api.ts`).
 */
const NETWORK_FAILURE = /fetch|network|load failed/i;

function nonValidationMessage(err: unknown, fallback: string): string {
  if (err instanceof TypeError && NETWORK_FAILURE.test(err.message)) {
    return ApiTransportMessages.OFFLINE;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * Apply server `fieldErrors` onto a react-hook-form instance (with optional
 * API→form path remapping). Toasts only when nothing can be shown under a field
 * (unmapped keys or non-validation failures) — mapped field errors stay quiet.
 *
 * When a 400/409 validation body is present, previous `type: "server"` errors
 * are cleared first so the response replaces (not unions) the displayed set.
 */
export function applyFormApiErrors<
  T extends FieldValues,
  TContext = unknown,
  TTransformed extends FieldValues = T,
>(
  form: UseFormReturn<T, TContext, TTransformed>,
  err: unknown,
  opts: {
    /** API field name → form field path (may be a nested string path). */
    pathMap?: Record<string, string>;
    fallbackMessage: string;
  },
): boolean {
  const validation = getValidationErrorBody(err);
  if (validation) assertEnvelopeShape(validation, opts.fallbackMessage);
  if (!validation?.fieldErrors) {
    toast.error(nonValidationMessage(err, opts.fallbackMessage));
    return false;
  }

  clearServerErrors(form);

  const mappable: Record<string, string[]> = {};
  const unmappedMessages: string[] = [];
  const typedPathMap = opts.pathMap as
    | Record<string, FieldPath<T>>
    | undefined;

  for (const [apiPath, messages] of Object.entries(validation.fieldErrors)) {
    const formPath = String(opts.pathMap?.[apiPath] ?? apiPath);
    if (isKnownFormField(form, formPath)) {
      mappable[apiPath] = messages;
    } else {
      for (const message of messages) {
        if (message) unmappedMessages.push(message);
      }
    }
  }

  if (Object.keys(mappable).length > 0) {
    applyApiValidationErrors(form, mappable, typedPathMap);
  }

  if (unmappedMessages.length > 0) {
    toast.error(unmappedMessages[0]!);
    return Object.keys(mappable).length > 0;
  }

  if (Object.keys(mappable).length === 0) {
    toast.error(validation.error ?? opts.fallbackMessage);
    return false;
  }

  return true;
}
