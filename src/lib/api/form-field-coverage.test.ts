/**
 * Guards the one contract that survives repo separation: server `fieldErrors`
 * keys must resolve to real form fields.
 *
 * Because `applyFormApiErrors` downgrades an unrecognised key to a toast, a
 * renamed server path breaks error display with nothing failing anywhere -
 * no exception, no console warning, just a message that stops appearing under
 * its input. This table is hand-maintained on purpose: editing it is the moment
 * someone notices a rename.
 *
 * `serverPaths` are transcribed from the API's schemas. If a path here no
 * longer resolves, either the form renamed a field or the API did.
 */
import { describe, expect, it } from "vitest";
import {
  emptySignupFormValues,
  signupStepIndexForField,
  SIGNUP_COMPANY_STEP_FIELDS,
  SIGNUP_USER_STEP_FIELDS,
} from "@/lib/signup/signup-form-schema";
import { checkEnvelopeShape, FIELD_PATH_RE } from "./validation-envelope";

/** Mirrors isKnownFormField: walk the whole dotted path, numbers index arrays. */
function resolves(values: unknown, path: string): boolean {
  let cursor: unknown = values;
  for (const segment of path.split(".")) {
    if (cursor == null || typeof cursor !== "object") return false;
    if (Array.isArray(cursor)) {
      const i = Number(segment);
      if (!Number.isInteger(i) || i < 0) return false;
      cursor = cursor[i];
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(cursor, segment)) return false;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return true;
}

type Row = {
  name: string;
  /** Keys the API can put in fieldErrors for this form. */
  serverPaths: string[];
  formValues: () => Record<string, unknown>;
  /** API path -> form path, where the two deliberately differ. */
  pathMap?: Record<string, string>;
};

const ROWS: Row[] = [
  {
    name: "POST /auth/signup (bidderSignupSchema)",
    serverPaths: [
      "companyName",
      "name",
      "userLoginName",
      "emailId",
      "phoneNumber",
      "locationId",
      "pincode",
      "gstin",
      "pan",
      "materials",
    ],
    formValues: () => emptySignupFormValues() as unknown as Record<string, unknown>,
    // the form registers a composite `location`; the API speaks `locationId`
    pathMap: { locationId: "location" },
  },
];

describe("server field paths resolve to form fields", () => {
  for (const row of ROWS) {
    it(row.name, () => {
      const values = row.formValues();
      const unresolved = row.serverPaths.filter(
        (p) => !resolves(values, row.pathMap?.[p] ?? p),
      );
      expect(
        unresolved,
        `these API fieldErrors keys would be downgraded to a toast instead of ` +
          `rendering under their input:\n  ${unresolved.join("\n  ")}\n` +
          `Either the form renamed a field, or the API did. Add a pathMap entry ` +
          `or fix the form.`,
      ).toEqual([]);
    });
  }

  it("every server path is syntactically legal per the envelope contract", () => {
    const illegal = ROWS.flatMap((r) => r.serverPaths).filter((p) => !FIELD_PATH_RE.test(p));
    expect(illegal).toEqual([]);
  });

  it("every signup field belongs to exactly one wizard step", () => {
    const values = emptySignupFormValues();
    const declared = new Set<string>([
      ...SIGNUP_COMPANY_STEP_FIELDS,
      ...SIGNUP_USER_STEP_FIELDS,
    ]);
    for (const key of Object.keys(values)) {
      expect(declared.has(key), `${key} is in no step tuple`).toBe(true);
    }
    // the API's locationId must route to the step holding the location picker
    expect(signupStepIndexForField("locationId")).toBe(0);
    expect(signupStepIndexForField("userLoginName")).toBe(1);
  });
});

describe("envelope shape checking", () => {
  it("accepts a conforming body", () => {
    expect(
      checkEnvelopeShape({
        error: "Please fix the highlighted fields.",
        fieldErrors: { "companyInfo.pan": ["PAN is required."], "plantLocations.0.kamId": ["x"] },
      }),
    ).toEqual([]);
  });

  it("rejects bracket path syntax (clause 3)", () => {
    const v = checkEnvelopeShape({ error: "x", fieldErrors: { "plantLocations[0].kamId": ["y"] } });
    expect(v).toHaveLength(1);
    expect(v[0]!.kind).toBe("path");
  });

  it("rejects an empty key, which clause 4 forbids", () => {
    const v = checkEnvelopeShape({ error: "x", fieldErrors: { "": ["y"] } });
    expect(v.some((x) => x.kind === "path")).toBe(true);
  });

  it("rejects a missing error string and an empty message array", () => {
    expect(checkEnvelopeShape({ fieldErrors: {} }).length).toBeGreaterThan(0);
    expect(checkEnvelopeShape({ error: "x", fieldErrors: { a: [] } }).length).toBeGreaterThan(0);
  });
});
