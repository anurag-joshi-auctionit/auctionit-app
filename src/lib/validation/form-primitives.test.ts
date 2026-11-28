import { describe, expect, it } from "vitest";
import { z } from "zod";
import { EMAIL_REGEX } from "@/lib/validation/formatted-input";
import {
  atLeastOneField, commaSeparatedEmails, nonEmptyArray, nullableText, optionalEmail,
  optionalIndianPhone, optionalNumber, optionalPan, optionalWebsite, requiredDate,
  requiredEmail, requiredEnumSelect, requiredGstin, requiredIdString, requiredIndianPhone,
  requiredLocation, requiredNumber, requiredPan, requiredPincode, requiredSelect,
  requiredText, requiredTimeOfDay, toNumOrNull,
} from "./form-primitives";

const REQ = "is required";
const BAD = "is invalid";
const MAX = "too long";
const ok = (s: z.ZodTypeAny, v: unknown) => s.safeParse(v).success;
const msg = (s: z.ZodTypeAny, v: unknown) => {
  const r = s.safeParse(v);
  return r.success ? null : r.error.issues[0]!.message;
};
const out = (s: z.ZodTypeAny, v: unknown) => {
  const r = s.safeParse(v);
  return r.success ? r.data : `FAIL: ${r.error.issues[0]!.message}`;
};

describe("requiredText", () => {
  it("trims, rejects blank and missing with the same message", () => {
    expect(out(requiredText(REQ), "  hi  ")).toBe("hi");
    for (const v of [undefined, null, "", "   ", 7]) expect(msg(requiredText(REQ), v)).toBe(REQ);
  });
  it("applies an explicit max message", () => {
    expect(msg(requiredText(REQ, { max: 3, maxMessage: MAX }), "abcd")).toBe(MAX);
  });
});

describe("nullableText", () => {
  it("maps blank and missing to null", () => {
    for (const v of ["", "   ", undefined]) expect(out(nullableText(), v)).toBeNull();
    expect(out(nullableText(), " hi ")).toBe("hi");
  });
});

describe("formatted strings", () => {
  it("pincode normalizes then checks the pattern", () => {
    expect(out(requiredPincode(REQ, BAD), "560001")).toBe("560001");
    expect(msg(requiredPincode(REQ, BAD), "")).toBe(REQ);
    expect(msg(requiredPincode(REQ, BAD), "12")).toBe(BAD);
  });
  it("PAN uppercases via normalize", () => {
    expect(out(requiredPan(REQ, BAD), "abcde1234f")).toBe("ABCDE1234F");
    expect(msg(requiredPan(REQ, BAD), "nope")).toBe(BAD);
  });
  it("GSTIN accepts a valid value and rejects a malformed one", () => {
    expect(ok(requiredGstin(REQ, BAD), "22AAAAA0000A1Z5")).toBe(true);
    expect(msg(requiredGstin(REQ, BAD), "22AAAAA")).toBe(BAD);
  });
  it("phone normalizes and enforces 10 digits", () => {
    expect(out(requiredIndianPhone(REQ, BAD), "9876543210")).toBe("9876543210");
    expect(msg(requiredIndianPhone(REQ, BAD), "12345")).toBe(BAD);
  });
  it("optional variants map blank to null", () => {
    expect(out(optionalPan(BAD), "")).toBeNull();
    expect(out(optionalIndianPhone(BAD), undefined)).toBeNull();
    expect(msg(optionalPan(BAD), "nope")).toBe(BAD);
  });
  it("optionalWebsite maps blank to null and validates otherwise", () => {
    expect(out(optionalWebsite(BAD), "")).toBeNull();
    expect(ok(optionalWebsite(BAD), "example.com")).toBe(true);
    expect(msg(optionalWebsite(BAD), "not a site")).toBe(BAD);
  });
});

describe("email matches the server, not EMAIL_REGEX", () => {
  const s = requiredEmail(REQ, BAD, { max: 250, maxMessage: MAX });

  it("lowercases and trims a valid address", () => {
    expect(out(s, "  A@B.COM ")).toBe("a@b.com");
  });

  it("uses the required message for blank and the invalid one for malformed", () => {
    expect(msg(s, "")).toBe(REQ);
    expect(msg(s, "nope")).toBe(BAD);
  });

  /**
   * The reason this primitive does not use EMAIL_REGEX.
   *
   * EMAIL_REGEX accepts all six of these; the API's zod .email() rejects them.
   * Before this, a user could clear browser validation and still take a 400.
   * The server is the stricter side and stays that way, so the browser matches
   * it. If this test fails, the two sides have drifted apart again.
   */
  it("rejects the six forms EMAIL_REGEX would have let through", () => {
    const divergent = [
      "a@b.c", "a@-b.com", "üser@example.com",
      "a@[127.0.0.1]", "'quoted'@example.com", "a@b_c.com",
    ];
    for (const v of divergent) {
      expect(EMAIL_REGEX.test(v), `${v}: EMAIL_REGEX should accept`).toBe(true);
      expect(ok(s, v), `${v}: the form must now reject it, as the server does`).toBe(false);
      expect(msg(s, v)).toBe(BAD);
    }
  });

  it("still accepts ordinary addresses both sides agree on", () => {
    for (const v of ["a@b.com", "user.name+tag@example.co.uk", "UPPER@EXAMPLE.COM"]) {
      expect(EMAIL_REGEX.test(v)).toBe(true);
      expect(ok(s, v), v).toBe(true);
    }
  });

  it("enforces the max length", () => {
    expect(msg(s, `${"x".repeat(250)}@example.com`)).toBe(MAX);
  });

  it("optionalEmail maps blank to null", () => {
    expect(out(optionalEmail(BAD), "")).toBeNull();
    expect(out(optionalEmail(BAD), "A@B.COM")).toBe("a@b.com");
    expect(msg(optionalEmail(BAD), "a@b.c")).toBe(BAD);
  });
});

describe("selects and ids", () => {
  it("requiredSelect rejects the empty sentinel", () => {
    expect(msg(requiredSelect(REQ), "")).toBe(REQ);
    expect(out(requiredSelect(REQ), "x")).toBe("x");
  });
  it("requiredIdString turns a string into a positive int", () => {
    expect(out(requiredIdString(REQ), "12")).toBe(12);
    expect(msg(requiredIdString(REQ), "")).toBe(REQ);
    expect(msg(requiredIdString(REQ), "0")).toBe(REQ);
    expect(msg(requiredIdString(REQ), "abc")).toBe(REQ);
  });
  it("requiredEnumSelect treats '' and null as missing", () => {
    const s = requiredEnumSelect(["a", "b"] as const, REQ);
    expect(out(s, "a")).toBe("a");
    expect(msg(s, "")).toBe(REQ);
    expect(msg(s, null)).toBe(REQ);
    expect(msg(s, "zzz")).toBe(REQ);
  });
});

describe("numbers", () => {
  it("requiredNumber treats null and '' as missing", () => {
    expect(out(requiredNumber(REQ), 5)).toBe(5);
    expect(msg(requiredNumber(REQ), null)).toBe(REQ);
    expect(msg(requiredNumber(REQ), "")).toBe(REQ);
  });
  it("applies range and int constraints", () => {
    const s = requiredNumber(REQ, { min: 1, max: 10, int: true, rangeMessage: BAD });
    expect(out(s, 5)).toBe(5);
    expect(msg(s, 0)).toBe(BAD);
    expect(msg(s, 11)).toBe(BAD);
    expect(msg(s, 1.5)).toBe(BAD);
  });
  it("optionalNumber keeps null", () => {
    expect(out(optionalNumber(), null)).toBeNull();
    expect(out(optionalNumber(), undefined)).toBeNull();
    expect(out(optionalNumber(), 3)).toBe(3);
  });
  it("toNumOrNull is the single copy", () => {
    expect(toNumOrNull("")).toBeNull();
    expect(toNumOrNull("  ")).toBeNull();
    expect(toNumOrNull("abc")).toBeNull();
    expect(toNumOrNull(" 12 ")).toBe(12);
  });
});

describe("dates and times", () => {
  it("requiredDate wants YYYY-MM-DD", () => {
    expect(out(requiredDate(REQ, BAD), "2030-01-01")).toBe("2030-01-01");
    expect(msg(requiredDate(REQ, BAD), "")).toBe(REQ);
    expect(msg(requiredDate(REQ, BAD), "01/01/2030")).toBe(BAD);
  });
  it("requiredTimeOfDay wants HH:mm", () => {
    expect(out(requiredTimeOfDay(REQ, BAD), "09:30")).toBe("09:30");
    expect(msg(requiredTimeOfDay(REQ, BAD), "9am")).toBe(BAD);
  });
});

describe("composites", () => {
  const empty = { locationId: null, city: null, state: null, country: null };

  it("requiredLocation reports on the object, not locationId", () => {
    const s = requiredLocation(REQ);
    expect(ok(s, { ...empty, locationId: 4 })).toBe(true);
    const r = s.safeParse(empty);
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0]!.message).toBe(REQ);
      // the path must stay empty so the enclosing field name is used
      expect(r.error.issues[0]!.path).toEqual([]);
    }
  });

  it("nonEmptyArray needs at least one item", () => {
    const s = nonEmptyArray(z.number(), REQ);
    expect(msg(s, [])).toBe(REQ);
    expect(ok(s, [1])).toBe(true);
  });

  it("commaSeparatedEmails validates each entry", () => {
    const s = commaSeparatedEmails(BAD, REQ);
    // a normalised comma-joined string, matching the API's wire format
    expect(out(s, "a@b.com, C@D.com")).toBe("a@b.com, c@d.com");
    expect(msg(s, "")).toBe(REQ);
    expect(msg(s, "a@b.com, nope")).toBe(BAD);
  });

  it("atLeastOneField emits on a representative field, never the root", () => {
    const schema = z
      .object({ name: z.string().optional(), isActive: z.boolean().optional() })
      .superRefine(atLeastOneField<{ name?: string; isActive?: boolean }>(REQ, "name"));
    const r = schema.safeParse({});
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0]!.path).toEqual(["name"]);
      expect(r.error.issues[0]!.message).toBe(REQ);
    }
    expect(ok(schema, { name: "x" })).toBe(true);
  });
});
