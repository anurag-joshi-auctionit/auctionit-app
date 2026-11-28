/**
 * Form-shaped Zod primitives.
 *
 * These are deliberately NOT the API's request schemas. Input is whatever React
 * stores in form state (a string from a text input, `number | null` from a
 * numeric one, `""` from an unselected `<select>`); output is what the request
 * body wants. That gap is the whole point: a form never declares its own value
 * type, the schema does.
 *
 *   const form = useForm<
 *     z.input<typeof schema>,     // form state
 *     unknown,
 *     z.output<typeof schema>     // what handleSubmit receives
 *   >({ resolver: zodResolver(schema), mode: "onSubmit", reValidateMode: "onSubmit" })
 *
 * Every message is a parameter. Never a literal - validation copy lives in
 * src/messages/<domain>/messages.ts (AGENTS.md).
 *
 * Rules here mirror the API's src/lib/validation/normalized-string.ts and the
 * per-domain schemas, so a value that passes here passes there. Where the two
 * sides could drift, form-primitives.test.ts pins the agreement.
 */
import { z } from "zod";
import {
  EMAIL_REGEX,
  GSTIN_REGEX,
  INDIAN_MOBILE_REGEX,
  isValidWebsiteUrl,
  normalizeEmailInput,
  normalizeGstinInput,
  normalizeIndianMobileInput,
  normalizePanInput,
  normalizePincodeInput,
  normalizeTanInput,
  PAN_REGEX,
  PINCODE_REGEX,
  TAN_REGEX,
} from "@/lib/validation/formatted-input";

type MaxOpts = { max?: number; maxMessage?: string };

const withMax = <T extends z.ZodString>(s: T, o?: MaxOpts) =>
  o?.max == null ? s : o.maxMessage ? s.max(o.max, o.maxMessage) : s.max(o.max);

/* ── text ─────────────────────────────────────────────────────────────── */

/** Trimmed, must be non-empty. Mirrors the API's requiredString. */
export const requiredText = (message: string, o?: MaxOpts) =>
  withMax(z.string({ error: message }).trim().min(1, message), o);

/** Trimmed; `""` stays `""`. */
export const optionalText = (o?: MaxOpts) => withMax(z.string().trim(), o).optional();

/** Trimmed; `""` and `undefined` become `null`. */
export const nullableText = (o?: MaxOpts) =>
  withMax(z.string().trim(), o)
    .optional()
    .transform((v) => (v == null || v === "" ? null : v));

/* ── formatted strings ────────────────────────────────────────────────── */

/**
 * Normalize, then check the pattern. Mirrors the API's requiredNormalized:
 * a missing or blank value gets `requiredMessage`, a malformed one gets
 * `invalidMessage`.
 */
export function requiredPattern(
  regex: RegExp,
  requiredMessage: string,
  invalidMessage: string,
  opts?: MaxOpts & { normalize?: (v: string) => string },
) {
  const base = requiredText(requiredMessage, opts);
  const normalize = opts?.normalize;
  return (normalize ? base.transform(normalize) : base).refine((v) => regex.test(v), invalidMessage);
}

/** Blank becomes `null`; otherwise normalize and check the pattern. */
export function optionalPattern(
  regex: RegExp,
  invalidMessage: string,
  opts?: MaxOpts & { normalize?: (v: string) => string },
) {
  const normalize = opts?.normalize ?? ((v: string) => v);
  return withMax(z.string().trim(), opts)
    .optional()
    .transform((v) => (v == null || v === "" ? null : normalize(v)))
    .refine((v) => v === null || regex.test(v), invalidMessage);
}

export const requiredPincode = (requiredMessage: string, invalidMessage: string) =>
  requiredPattern(PINCODE_REGEX, requiredMessage, invalidMessage, { normalize: normalizePincodeInput });
export const optionalPincode = (invalidMessage: string) =>
  optionalPattern(PINCODE_REGEX, invalidMessage, { normalize: normalizePincodeInput });

export const requiredPan = (requiredMessage: string, invalidMessage: string) =>
  requiredPattern(PAN_REGEX, requiredMessage, invalidMessage, { normalize: normalizePanInput });
export const optionalPan = (invalidMessage: string) =>
  optionalPattern(PAN_REGEX, invalidMessage, { normalize: normalizePanInput });

export const requiredGstin = (requiredMessage: string, invalidMessage: string) =>
  requiredPattern(GSTIN_REGEX, requiredMessage, invalidMessage, { normalize: normalizeGstinInput });
export const optionalGstin = (invalidMessage: string) =>
  optionalPattern(GSTIN_REGEX, invalidMessage, { normalize: normalizeGstinInput });

export const requiredTan = (requiredMessage: string, invalidMessage: string) =>
  requiredPattern(TAN_REGEX, requiredMessage, invalidMessage, { normalize: normalizeTanInput });
export const optionalTan = (invalidMessage: string) =>
  optionalPattern(TAN_REGEX, invalidMessage, { normalize: normalizeTanInput });

export const requiredIndianPhone = (requiredMessage: string, invalidMessage: string) =>
  requiredPattern(INDIAN_MOBILE_REGEX, requiredMessage, invalidMessage, {
    normalize: normalizeIndianMobileInput,
  });
export const optionalIndianPhone = (invalidMessage: string) =>
  optionalPattern(INDIAN_MOBILE_REGEX, invalidMessage, { normalize: normalizeIndianMobileInput });

/**
 * Email uses zod's own check, NOT EMAIL_REGEX.
 *
 * EMAIL_REGEX is strictly more permissive than the API's validation, so using
 * it here let a user clear the browser and still take a 400 from the server on
 * six forms (a@b.c, a@-b.com, a non-ASCII local part, a@[127.0.0.1],
 * 'quoted'@example.com, a@b_c.com). The server is the stricter side and is
 * staying that way, so the browser matches it. EMAIL_REGEX remains exported
 * from formatted-input for input masking, not validation.
 */
export const requiredEmail = (requiredMessage: string, invalidMessage: string, o?: MaxOpts) =>
  withMax(z.string({ error: requiredMessage }).trim().min(1, requiredMessage), o)
    .email(invalidMessage)
    .transform(normalizeEmailInput);

export const optionalEmail = (invalidMessage: string, o?: MaxOpts) =>
  withMax(z.string().trim(), o)
    .optional()
    .transform((v) => (v == null || v === "" ? null : normalizeEmailInput(v)))
    .refine((v) => v === null || z.string().email().safeParse(v).success, invalidMessage);

/** Blank becomes `null`; otherwise must look like a website. */
export const optionalWebsite = (invalidMessage: string, o?: MaxOpts) =>
  withMax(z.string().trim(), o)
    .optional()
    .transform((v) => (v == null || v === "" ? null : v))
    .refine((v) => v === null || isValidWebsiteUrl(v), invalidMessage);

/* ── comma-separated lists ────────────────────────────────────────────── */

const splitList = (v: string) => v.split(",").map((p) => p.trim()).filter((p) => p.length > 0);

/**
 * One text input holding several values. Collapses the four near-identical
 * hand-written validators the admin repo grew.
 */
export function commaSeparated(opts: {
  regex: RegExp;
  invalidMessage: string;
  requiredMessage?: string;
  normalize?: (v: string) => string;
  max?: number;
  maxMessage?: string;
}) {
  const norm = opts.normalize ?? ((v: string) => v);
  const base = withMax(z.string().trim(), opts).optional();
  return base
    .transform((v) => (v == null ? "" : v))
    .superRefine((v, ctx) => {
      const parts = splitList(v);
      if (parts.length === 0) {
        if (opts.requiredMessage) ctx.addIssue({ code: "custom", message: opts.requiredMessage });
        return;
      }
      if (!parts.every((p) => opts.regex.test(norm(p))))
        ctx.addIssue({ code: "custom", message: opts.invalidMessage });
    })
    // Output a normalised comma-joined STRING, exactly as the API's
    // lowercaseCommaSeparatedEmails does. Returning an array would change the
    // field's value type between input and output and diverge from the wire
    // format the server expects back.
    .transform((v) => splitList(v).map(norm).join(", "));
}

export const commaSeparatedEmails = (invalidMessage: string, requiredMessage?: string) =>
  commaSeparated({ regex: EMAIL_REGEX, invalidMessage, requiredMessage, normalize: normalizeEmailInput });

export const commaSeparatedPhones = (invalidMessage: string, requiredMessage?: string) =>
  commaSeparated({
    regex: INDIAN_MOBILE_REGEX,
    invalidMessage,
    requiredMessage,
    normalize: normalizeIndianMobileInput,
  });

/* ── selects and ids ──────────────────────────────────────────────────── */

/** A `<select>` whose empty state is `""` and whose value stays a string. */
export const requiredSelect = (message: string) =>
  z.string({ error: message }).trim().min(1, message);

/** `"12"` in, `12` out. Replaces the toNumOrNull-then-assert dance. */
export const requiredIdString = (message: string) =>
  z
    .string({ error: message })
    .trim()
    .min(1, message)
    .transform((v) => Number(v))
    .pipe(z.number({ error: message }).int(message).positive(message));

/** `""` in, `null` out. */
export const optionalIdString = () =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v == null || v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v > 0));

/**
 * A `<select>` whose empty state is the `""` sentinel. Input is `T | ""`,
 * output is `T`, so the sentinel never escapes into a request body - and, as
 * with requiredNumber, the input type stays precise instead of `unknown`.
 */
export function requiredEnumSelect<const T extends readonly [string, ...string[]]>(
  values: T,
  message: string,
) {
  return z
    // the union's own error must carry the message too, otherwise a value
    // outside the set surfaces zod's generic "Invalid input"
    .union([z.enum(values), z.literal(""), z.null()], { error: message })
    .transform((v, ctx) => {
    if (v === "" || v === null) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return v;
  });
}

/* ── numbers ──────────────────────────────────────────────────────────── */

type NumOpts = { min?: number; max?: number; int?: boolean; rangeMessage?: string };

/**
 * Input `number | null` (what a blank numeric input stores), output `number`.
 *
 * Deliberately NOT z.preprocess: that widens the input type to `unknown`,
 * which propagates into useForm's TFieldValues and breaks Control typing at
 * every FormField. A nullable number plus a transform keeps the input type
 * precise, which is the entire point of this layer.
 */
export function requiredNumber(message: string, o?: NumOpts) {
  let n = z.number({ error: message });
  if (o?.int) n = n.int(o.rangeMessage ?? message);
  if (o?.min != null) n = n.min(o.min, o.rangeMessage ?? message);
  if (o?.max != null) n = n.max(o.max, o.rangeMessage ?? message);
  return n.nullable().transform((v, ctx) => {
    if (v === null) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return v;
  });
}

/** Input `number | null`, output `number | null`. */
export function optionalNumber(o?: NumOpts & { invalidMessage?: string }) {
  let n = z.number();
  if (o?.int) n = n.int(o.rangeMessage ?? o?.invalidMessage ?? "");
  if (o?.min != null) n = n.min(o.min, o.rangeMessage ?? o?.invalidMessage ?? "");
  if (o?.max != null) n = n.max(o.max, o.rangeMessage ?? o?.invalidMessage ?? "");
  return n.nullable().optional().transform((v) => (v == null ? null : v));
}

/** The single surviving copy; the admin repo had two. */
export function toNumOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

/* ── dates and times (form-shaped string formats) ─────────────────────── */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export const requiredDate = (message: string, invalidMessage = message) =>
  requiredText(message).refine((v) => DATE_RE.test(v), invalidMessage);
export const optionalDate = (invalidMessage: string) =>
  nullableText().refine((v) => v === null || DATE_RE.test(v), invalidMessage);

export const requiredDateTimeLocal = (message: string, invalidMessage = message) =>
  requiredText(message).refine((v) => DATETIME_LOCAL_RE.test(v), invalidMessage);
export const optionalDateTimeLocal = (invalidMessage: string) =>
  nullableText().refine((v) => v === null || DATETIME_LOCAL_RE.test(v), invalidMessage);

export const requiredTimeOfDay = (message: string, invalidMessage = message) =>
  requiredText(message).refine((v) => TIME_RE.test(v), invalidMessage);
export const optionalTimeOfDay = (invalidMessage: string) =>
  nullableText().refine((v) => v === null || TIME_RE.test(v), invalidMessage);

/* ── composites ───────────────────────────────────────────────────────── */

/** The shape a location picker stores. */
export type LocationValue = {
  locationId: number | null;
  city: string | null;
  state: string | null;
  country: string | null;
};

const locationObject = z.object({
  locationId: z.number().nullable(),
  city: z.string().nullable(),
  state: z.string().nullable(),
  country: z.string().nullable(),
});

/**
 * Refines the OBJECT, not `locationId`, so the issue path is `["location"]` -
 * the name the FormField is registered under. Refining the inner field would
 * put the issue at `location.locationId`, where FormMessage renders nothing.
 */
export const requiredLocation = (message: string) =>
  locationObject.refine((v) => v.locationId != null && v.locationId > 0, { message });

export const optionalLocation = () => locationObject;

export const nonEmptyArray = <T extends z.ZodTypeAny>(item: T, message: string) =>
  z.array(item).min(1, message);

/**
 * The client mirror of the API's "patch body must not be empty" guards.
 * Emits on a representative field, never the root: FormMessage cannot render a
 * root issue, which is the same reason the API never puts one on the wire.
 */
export function atLeastOneField<T extends Record<string, unknown>>(
  message: string,
  representativePath: keyof T & string,
) {
  return (data: T, ctx: z.RefinementCtx) => {
    const anySet = Object.values(data).some((v) => v !== undefined && v !== null && v !== "");
    if (!anySet) ctx.addIssue({ code: "custom", path: [representativePath], message });
  };
}
