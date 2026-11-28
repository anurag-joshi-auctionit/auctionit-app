/**
 * Contract test for the signup form schema.
 *
 * Each case is named after the message constant it asserts, so this file reads
 * as a specification of the client-checkable rules - the half of the
 * validation-rule inventory that lives in a repo that stays maintained.
 *
 * The rules mirror the API's bidderSignupSchema. What is deliberately absent is
 * everything the browser cannot know: username and email uniqueness, and
 * whether the chosen location still exists. Those stay server-only and arrive
 * as fieldErrors.
 */
import { describe, expect, it } from "vitest";
import { BiddersValidationMessages as V } from "@/messages/bidders/messages";
import {
  emptySignupFormValues,
  signupSchema,
  signupStepIndexForField,
  toSignupRequestBody,
  type SignupFormValues,
} from "./signup-form-schema";

const valid = (): SignupFormValues => ({
  companyName: "Acme Steel",
  name: "Asha Rao",
  userLoginName: "asha",
  emailId: "asha@acme.com",
  phoneNumber: "9876543210",
  location: { locationId: 7, city: "Pune", state: "MH", country: "IN" },
  pincode: "411001",
  gstin: "22AAAAA0000A1Z5",
  pan: "ABCDE1234F",
  materials: [1, 2],
});

const errorsFor = (v: unknown): Record<string, string> => {
  const r = signupSchema.safeParse(v);
  if (r.success) return {};
  const out: Record<string, string> = {};
  for (const i of r.error.issues) out[i.path.join(".") || "<root>"] ??= i.message;
  return out;
};
const errorOn = (field: keyof SignupFormValues, patch: Partial<SignupFormValues>) =>
  errorsFor({ ...valid(), ...patch })[field];

describe("a complete, valid signup", () => {
  it("parses and normalises every field", () => {
    const r = signupSchema.safeParse({
      ...valid(),
      companyName: "  Acme Steel  ",
      emailId: "  ASHA@ACME.COM ",
      pan: "abcde1234f",
      gstin: "22aaaaa0000a1z5",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.companyName).toBe("Acme Steel");
      expect(r.data.emailId).toBe("asha@acme.com");
      expect(r.data.pan).toBe("ABCDE1234F");
      expect(r.data.gstin).toBe("22AAAAA0000A1Z5");
    }
  });

  it("builds a request body whose only shape change is location -> locationId", () => {
    const r = signupSchema.safeParse(valid());
    expect(r.success).toBe(true);
    if (r.success) {
      const body = toSignupRequestBody(r.data);
      expect(body.locationId).toBe(7);
      expect(body).not.toHaveProperty("location");
      expect(body.companyName).toBe("Acme Steel");
      expect(body.materials).toEqual([1, 2]);
    }
  });
});

describe("the empty form reports every required field at once", () => {
  it("produces one error per field, none at the root", () => {
    const errs = errorsFor(emptySignupFormValues());
    expect(errs["<root>"]).toBeUndefined();
    expect(errs).toMatchObject({
      companyName: V.COMPANY_NAME_REQUIRED,
      name: V.NAME_REQUIRED,
      userLoginName: V.USERNAME_REQUIRED,
      emailId: V.EMAIL_REQUIRED,
      phoneNumber: V.PHONE_REQUIRED,
      location: V.LOCATION_REQUIRED,
      pincode: V.PINCODE_REQUIRED,
      gstin: V.GSTIN_REQUIRED,
      pan: V.PAN_REQUIRED,
      materials: V.MATERIALS_REQUIRED,
    });
  });

  it("reports location on the composite, where the FormField is registered", () => {
    const r = signupSchema.safeParse(emptySignupFormValues());
    expect(r.success).toBe(false);
    if (!r.success) {
      const paths = r.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("location");
      expect(paths).not.toContain("location.locationId");
    }
  });
});

describe("COMPANY_NAME_REQUIRED / COMPANY_NAME_MAX", () => {
  it("rejects blank and whitespace-only", () => {
    expect(errorOn("companyName", { companyName: "" })).toBe(V.COMPANY_NAME_REQUIRED);
    expect(errorOn("companyName", { companyName: "   " })).toBe(V.COMPANY_NAME_REQUIRED);
  });
  it("rejects over 100 characters", () => {
    expect(errorOn("companyName", { companyName: "x".repeat(101) })).toBe(V.COMPANY_NAME_MAX);
  });
});

describe("NAME_REQUIRED / NAME_MAX", () => {
  it("rejects blank and over 100 characters", () => {
    expect(errorOn("name", { name: "" })).toBe(V.NAME_REQUIRED);
    expect(errorOn("name", { name: "x".repeat(101) })).toBe(V.NAME_MAX);
  });
});

describe("USERNAME_REQUIRED / USERNAME_MAX", () => {
  it("rejects blank and over 50 characters", () => {
    expect(errorOn("userLoginName", { userLoginName: "" })).toBe(V.USERNAME_REQUIRED);
    expect(errorOn("userLoginName", { userLoginName: "x".repeat(51) })).toBe(V.USERNAME_MAX);
  });
});

describe("EMAIL_REQUIRED / INVALID_EMAIL / EMAIL_MAX", () => {
  it("rejects blank, malformed and over 250 characters", () => {
    expect(errorOn("emailId", { emailId: "" })).toBe(V.EMAIL_REQUIRED);
    expect(errorOn("emailId", { emailId: "nope" })).toBe(V.INVALID_EMAIL);
    expect(errorOn("emailId", { emailId: `${"x".repeat(250)}@a.com` })).toBe(V.EMAIL_MAX);
  });
  it("rejects the forms EMAIL_REGEX accepts but the server does not", () => {
    for (const bad of ["a@b.c", "a@-b.com", "a@b_c.com", "a@[127.0.0.1]"]) {
      expect(errorOn("emailId", { emailId: bad }), bad).toBe(V.INVALID_EMAIL);
    }
  });
});

describe("PHONE_REQUIRED / INVALID_PHONE", () => {
  it("rejects blank and a wrong-length number", () => {
    expect(errorOn("phoneNumber", { phoneNumber: "" })).toBe(V.PHONE_REQUIRED);
    expect(errorOn("phoneNumber", { phoneNumber: "12345" })).toBe(V.INVALID_PHONE);
  });
});

describe("PINCODE_REQUIRED / INVALID_PINCODE", () => {
  it("rejects blank and a non-6-digit value", () => {
    expect(errorOn("pincode", { pincode: "" })).toBe(V.PINCODE_REQUIRED);
    expect(errorOn("pincode", { pincode: "41100" })).toBe(V.INVALID_PINCODE);
  });
});

describe("PAN_REQUIRED / INVALID_PAN", () => {
  it("rejects blank and a malformed PAN", () => {
    expect(errorOn("pan", { pan: "" })).toBe(V.PAN_REQUIRED);
    expect(errorOn("pan", { pan: "ABCDE12345" })).toBe(V.INVALID_PAN);
  });
});

describe("GSTIN_REQUIRED / INVALID_GSTIN", () => {
  it("rejects blank and a malformed GSTIN", () => {
    expect(errorOn("gstin", { gstin: "" })).toBe(V.GSTIN_REQUIRED);
    expect(errorOn("gstin", { gstin: "22AAAAA" })).toBe(V.INVALID_GSTIN);
  });
});

describe("MATERIALS_REQUIRED", () => {
  it("rejects an empty selection", () => {
    expect(errorOn("materials", { materials: [] })).toBe(V.MATERIALS_REQUIRED);
  });
});

describe("LOCATION_REQUIRED", () => {
  it("rejects a picker that has not resolved an id", () => {
    const empty = { locationId: null, city: null, state: null, country: null };
    expect(errorOn("location", { location: empty })).toBe(V.LOCATION_REQUIRED);
    expect(errorOn("location", { location: { ...empty, locationId: 0 } })).toBe(
      V.LOCATION_REQUIRED,
    );
  });
});

describe("step routing", () => {
  it("sends company fields to step 0 and user fields to step 1", () => {
    for (const f of ["companyName", "gstin", "pan", "location", "pincode", "materials"]) {
      expect(signupStepIndexForField(f), f).toBe(0);
    }
    for (const f of ["name", "userLoginName", "emailId", "phoneNumber"]) {
      expect(signupStepIndexForField(f), f).toBe(1);
    }
  });
  it("routes the API's locationId to the step holding the picker", () => {
    expect(signupStepIndexForField("locationId")).toBe(0);
  });
});

describe("rules deliberately left to the server", () => {
  it("accepts a payload whose username or email may already be taken", () => {
    // uniqueness needs a database; the client must not guess, and the hint it
    // shows is advisory. These must parse so the request is actually sent.
    expect(signupSchema.safeParse(valid()).success).toBe(true);
    expect(
      signupSchema.safeParse({ ...valid(), userLoginName: "definitely-taken" }).success,
    ).toBe(true);
  });
});
