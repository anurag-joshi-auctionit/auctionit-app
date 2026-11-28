import { describe, expect, it } from "vitest";
import { AuthValidationMessages as M } from "@/messages/auth/messages";
import {
  changePasswordSchema,
  changePasswordWithCurrentSchema,
  forgotPasswordSchema,
  otpSchema,
} from "./schemas";
import type { z } from "zod";

/**
 * NOTE: this file is duplicated verbatim in the sibling frontend, as is the
 * schema module it covers. Sharing is deliberately off, so any change here
 * lands in both repos in the same pull request, with the same diff.
 */
function messagesFor(
  schema: { safeParse: (v: unknown) => z.ZodSafeParseResult<unknown> },
  input: unknown,
): Record<string, string[]> {
  const r = schema.safeParse(input);
  if (r.success) return {};
  const out: Record<string, string[]> = {};
  for (const i of r.error.issues) {
    (out[i.path.map(String).join(".")] ??= []).push(i.message);
  }
  return out;
}

const GOOD_PASSWORD = "Str0ng!pass";

describe("changePasswordSchema (reset-token flow)", () => {
  it("accepts a matching complex password and trims", () => {
    const r = changePasswordSchema.safeParse({
      currentPassword: "",
      newPassword: `  ${GOOD_PASSWORD}  `,
      confirmPassword: `  ${GOOD_PASSWORD}  `,
    });
    expect(r.success && r.data.newPassword).toBe(GOOD_PASSWORD);
  });

  it("NEW_PASSWORD_REQUIRED for a blank new password", () => {
    expect(
      messagesFor(changePasswordSchema, {
        currentPassword: "",
        newPassword: "   ",
        confirmPassword: GOOD_PASSWORD,
      }).newPassword,
    ).toContain(M.NEW_PASSWORD_REQUIRED);
  });

  it("PASSWORD_MIN_LENGTH under 8 characters", () => {
    expect(
      messagesFor(changePasswordSchema, {
        currentPassword: "",
        newPassword: "Ab!1",
        confirmPassword: "Ab!1",
      }).newPassword,
    ).toContain(M.PASSWORD_MIN_LENGTH);
  });

  it("PASSWORD_MAX_LENGTH over 50 characters", () => {
    const long = `Aa!${"x".repeat(60)}`;
    expect(
      messagesFor(changePasswordSchema, {
        currentPassword: "",
        newPassword: long,
        confirmPassword: long,
      }).newPassword,
    ).toContain(M.PASSWORD_MAX_LENGTH);
  });

  it("PASSWORD_COMPLEXITY without an upper, lower or special character", () => {
    for (const weak of ["alllowercase1!", "ALLUPPERCASE1!", "NoSpecials123"]) {
      expect(
        messagesFor(changePasswordSchema, {
          currentPassword: "",
          newPassword: weak,
          confirmPassword: weak,
        }).newPassword,
      ).toContain(M.PASSWORD_COMPLEXITY);
    }
  });

  it("CONFIRM_PASSWORD_REQUIRED for a blank confirmation", () => {
    expect(
      messagesFor(changePasswordSchema, {
        currentPassword: "",
        newPassword: GOOD_PASSWORD,
        confirmPassword: "  ",
      }).confirmPassword,
    ).toEqual([M.CONFIRM_PASSWORD_REQUIRED]);
  });

  it("PASSWORD_MISMATCH on confirmPassword, the field the user must change", () => {
    expect(
      messagesFor(changePasswordSchema, {
        currentPassword: "",
        newPassword: GOOD_PASSWORD,
        confirmPassword: `${GOOD_PASSWORD}x`,
      }),
    ).toEqual({ confirmPassword: [M.PASSWORD_MISMATCH] });
  });

  it("does not require currentPassword — the token flow has none", () => {
    expect(
      messagesFor(changePasswordSchema, {
        currentPassword: "",
        newPassword: GOOD_PASSWORD,
        confirmPassword: GOOD_PASSWORD,
      }),
    ).toEqual({});
  });
});

describe("changePasswordWithCurrentSchema (session flow)", () => {
  it("CURRENT_PASSWORD_REQUIRED when the current password is blank", () => {
    expect(
      messagesFor(changePasswordWithCurrentSchema, {
        currentPassword: "   ",
        newPassword: GOOD_PASSWORD,
        confirmPassword: GOOD_PASSWORD,
      }).currentPassword,
    ).toEqual([M.CURRENT_PASSWORD_REQUIRED]);
  });
});

describe("otpSchema", () => {
  it("accepts six digits", () => {
    expect(otpSchema.safeParse({ otp: "123456" }).success).toBe(true);
  });

  it("OTP_REQUIRED for a blank OTP", () => {
    expect(messagesFor(otpSchema, { otp: "  " }).otp).toContain(M.OTP_REQUIRED);
  });

  it("OTP_INVALID_LENGTH for the wrong length or non-digits", () => {
    expect(messagesFor(otpSchema, { otp: "12345" }).otp).toEqual([
      M.OTP_INVALID_LENGTH,
    ]);
    expect(messagesFor(otpSchema, { otp: "12345a" }).otp).toEqual([
      M.OTP_INVALID_LENGTH,
    ]);
  });
});

describe("forgotPasswordSchema", () => {
  const identify = {
    phase: "identify" as const,
    userLoginName: "someone",
    phone: "9876543210",
    otp: "",
  };

  it("USERNAME_REQUIRED and PHONE_REQUIRED together when both are blank", () => {
    const errors = messagesFor(forgotPasswordSchema, {
      ...identify,
      userLoginName: "  ",
      phone: "  ",
    });
    // A blank phone fails both the min(1) and the 10-digit check, so two
    // messages land on the field. react-hook-form surfaces the first, which is
    // the required one - the order here is what the user sees.
    expect(errors.userLoginName).toEqual([M.USERNAME_REQUIRED]);
    expect(errors.phone?.[0]).toBe(M.PHONE_REQUIRED);
  });

  it("INVALID_PHONE for a phone that is not 10 digits", () => {
    expect(messagesFor(forgotPasswordSchema, { ...identify, phone: "98765" }).phone).toEqual([
      M.INVALID_PHONE,
    ]);
  });

  it("does not demand an OTP before one has been sent", () => {
    expect(messagesFor(forgotPasswordSchema, identify)).toEqual({});
  });

  it("OTP_REQUIRED once the phase is verify", () => {
    expect(
      messagesFor(forgotPasswordSchema, { ...identify, phase: "verify" }).otp,
    ).toEqual([M.OTP_REQUIRED]);
  });

  it("OTP_INVALID_LENGTH in the verify phase for a short OTP", () => {
    expect(
      messagesFor(forgotPasswordSchema, { ...identify, phase: "verify", otp: "123" }).otp,
    ).toEqual([M.OTP_INVALID_LENGTH]);
  });

  it("accepts a six-digit OTP in the verify phase", () => {
    expect(
      messagesFor(forgotPasswordSchema, {
        ...identify,
        phase: "verify",
        otp: "123456",
      }),
    ).toEqual({});
  });
});
