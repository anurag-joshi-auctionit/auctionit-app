import { z } from "zod";
import { AuthValidationMessages } from "@/messages/auth/messages";

export const loginSchema = z.object({
  userLoginName: z
    .string()
    .trim()
    .min(1, AuthValidationMessages.USERNAME_REQUIRED),
  password: z
    .string()
    .trim()
    .min(1, AuthValidationMessages.PASSWORD_REQUIRED),
});

export type LoginFormData = z.infer<typeof loginSchema>;

/**
 * Mirrors the API's passwordComplexitySchema
 * (auctionit-api/src/lib/auth/password-rules.ts): 8-50 characters with at
 * least one upper, one lower and one special. Same regex, same messages.
 */
export const PASSWORD_COMPLEXITY_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,50}$/;

const newPassword = z
  .string({ error: AuthValidationMessages.NEW_PASSWORD_REQUIRED })
  .trim()
  .min(1, AuthValidationMessages.NEW_PASSWORD_REQUIRED)
  .min(8, AuthValidationMessages.PASSWORD_MIN_LENGTH)
  .max(50, AuthValidationMessages.PASSWORD_MAX_LENGTH)
  .regex(PASSWORD_COMPLEXITY_REGEX, AuthValidationMessages.PASSWORD_COMPLEXITY);

/**
 * The confirm-password check is new: this form previously had no client
 * validation at all, so a mismatch cost a round-trip. Reported on
 * confirmPassword, which is the field the user has to change.
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().trim(),
    newPassword,
    confirmPassword: z
      .string({ error: AuthValidationMessages.CONFIRM_PASSWORD_REQUIRED })
      .trim()
      .min(1, AuthValidationMessages.CONFIRM_PASSWORD_REQUIRED),
  })
  .superRefine((d, ctx) => {
    if (d.confirmPassword && d.newPassword !== d.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: AuthValidationMessages.PASSWORD_MISMATCH,
      });
    }
  });

export type ChangePasswordValues = z.input<typeof changePasswordSchema>;
export type ChangePasswordSubmit = z.output<typeof changePasswordSchema>;

/** Only required when there is no reset token, i.e. the session flow. */
export const changePasswordWithCurrentSchema = z
  .object({
    currentPassword: z
      .string({ error: AuthValidationMessages.CURRENT_PASSWORD_REQUIRED })
      .trim()
      .min(1, AuthValidationMessages.CURRENT_PASSWORD_REQUIRED),
    newPassword,
    confirmPassword: z
      .string({ error: AuthValidationMessages.CONFIRM_PASSWORD_REQUIRED })
      .trim()
      .min(1, AuthValidationMessages.CONFIRM_PASSWORD_REQUIRED),
  })
  .superRefine((d, ctx) => {
    if (d.confirmPassword && d.newPassword !== d.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: AuthValidationMessages.PASSWORD_MISMATCH,
      });
    }
  });

const OTP_RE = /^\d{6}$/;

export const otpSchema = z.object({
  otp: z
    .string({ error: AuthValidationMessages.OTP_REQUIRED })
    .trim()
    .min(1, AuthValidationMessages.OTP_REQUIRED)
    .regex(OTP_RE, AuthValidationMessages.OTP_INVALID_LENGTH),
});

export type OtpFormValues = z.input<typeof otpSchema>;
export type OtpSubmitValues = z.output<typeof otpSchema>;

/**
 * Forgot-password is one form across two phases, so the phase lives in form
 * state and validation is conditional on it - the same "flat input, conditional
 * rules" shape used for the admin settlement-corrections form. It avoids
 * demanding an OTP before one has been sent.
 */
export const forgotPasswordSchema = z
  .object({
    phase: z.enum(["identify", "verify"]),
    userLoginName: z
      .string({ error: AuthValidationMessages.USERNAME_REQUIRED })
      .trim()
      .min(1, AuthValidationMessages.USERNAME_REQUIRED),
    phone: z
      .string({ error: AuthValidationMessages.PHONE_REQUIRED })
      .trim()
      .min(1, AuthValidationMessages.PHONE_REQUIRED)
      .regex(/^\d{10}$/, AuthValidationMessages.INVALID_PHONE),
    otp: z.string().trim(),
  })
  .superRefine((d, ctx) => {
    if (d.phase !== "verify") return;
    if (!d.otp) {
      ctx.addIssue({ code: "custom", path: ["otp"], message: AuthValidationMessages.OTP_REQUIRED });
      return;
    }
    if (!OTP_RE.test(d.otp)) {
      ctx.addIssue({
        code: "custom",
        path: ["otp"],
        message: AuthValidationMessages.OTP_INVALID_LENGTH,
      });
    }
  });

export type ForgotPasswordValues = z.input<typeof forgotPasswordSchema>;
export type ForgotPasswordSubmit = z.output<typeof forgotPasswordSchema>;
