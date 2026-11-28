import { z } from "zod";
import { BiddersValidationMessages as V } from "@/messages/bidders/messages";
import { requiredText } from "@/lib/validation/form-primitives";

/** Mirrors the API's bidderBankAccountBodySchema. */
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export const bankAccountUpdateSchema = z.object({
  bankAccount: requiredText(V.BANK_ACCOUNT_REQUIRED, {
    max: 30,
    maxMessage: V.BANK_ACCOUNT_MAX,
  }).regex(/^\d+$/, V.BANK_ACCOUNT_INVALID),
  bankName: requiredText(V.BANK_NAME_REQUIRED, { max: 200, maxMessage: V.BANK_NAME_MAX }),
  bankIfsc: requiredText(V.BANK_IFSC_REQUIRED)
    .transform((v) => v.toUpperCase())
    .refine((v) => IFSC_REGEX.test(v), V.BANK_IFSC_INVALID),
  // The cheque is a FileList from a file input; the server validates the
  // decoded upload, so the form only checks that one was chosen.
  cheque: z.custom<FileList | null>().refine((v) => v != null && v.length > 0, V.BANK_CHEQUE_REQUIRED),
});

export type BankAccountUpdateValues = z.input<typeof bankAccountUpdateSchema>;
export type BankAccountUpdateSubmit = z.output<typeof bankAccountUpdateSchema>;
