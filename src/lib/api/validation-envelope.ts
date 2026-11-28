/**
 * Dev-time assertion that a validation response matches
 * docs/contracts/validation-error-envelope.md.
 *
 * The envelope is the only contract left between this app and the API, and it
 * is not expressible as a shared type: nothing crosses the repo boundary and
 * the backend is planned to move to Go. A violation is otherwise silent -
 * `applyFormApiErrors` would just toast a message instead of attaching it to a
 * field, which looks like a UI quirk rather than a broken contract.
 *
 * Costs one parse per FAILED submit, and only when import.meta.env.DEV.
 */
import { z } from "zod";

/** Clause 3: dot-joined, bare numeric array indices, no empty segments. */
export const FIELD_PATH_RE =
  /^[A-Za-z_][A-Za-z0-9_]*(\.(?:[A-Za-z_][A-Za-z0-9_]*|\d+))*$/;

export const validationEnvelopeSchema = z.object({
  error: z.string(),
  fieldErrors: z.record(z.string(), z.array(z.string()).min(1)),
});

export type EnvelopeViolation = { kind: string; detail: string };

/** Returns the violations rather than throwing; callers decide how loud to be. */
export function checkEnvelopeShape(body: unknown): EnvelopeViolation[] {
  const out: EnvelopeViolation[] = [];
  const parsed = validationEnvelopeSchema.safeParse(body);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      out.push({
        kind: "shape",
        detail: `${issue.path.join(".") || "<root>"}: ${issue.message}`,
      });
    }
    return out;
  }
  for (const key of Object.keys(parsed.data.fieldErrors)) {
    if (!FIELD_PATH_RE.test(key)) {
      out.push({
        kind: "path",
        detail: `"${key}" is not a valid field path (clause 3). Bracket syntax like a[0].b and empty keys are not allowed.`,
      });
    }
  }
  return out;
}

/** Logs violations in dev; a no-op in production. */
export function assertEnvelopeShape(body: unknown, context?: string): void {
  if (!import.meta.env.DEV) return;
  const violations = checkEnvelopeShape(body);
  if (violations.length === 0) return;
  // eslint-disable-next-line no-console
  console.error(
    `[validation-envelope] response violates docs/contracts/validation-error-envelope.md${
      context ? ` (${context})` : ""
    }:\n` + violations.map((v) => `  [${v.kind}] ${v.detail}`).join("\n"),
  );
}
