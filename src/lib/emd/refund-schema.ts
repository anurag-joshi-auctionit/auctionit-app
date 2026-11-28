import { z } from "zod";
import { EmdValidationMessages as M } from "@/messages/emd/messages";
import { nullableText, requiredNumber } from "@/lib/validation/form-primitives";

/**
 * Bidder-initiated EMD refund request.
 *
 * The amount input stores `number | null`, so the schema's input keeps the null
 * and its output is a number - the component no longer needs a non-null
 * assertion at the submit boundary.
 *
 * Whether the amount fits the available balance stays server-side: it depends
 * on live EMD state the browser does not hold, and the API answers with
 * REFUND_AMOUNT_EXCEEDS_BALANCE on the amount field.
 */
export const refundRequestSchema = z.object({
  amount: requiredNumber(M.AMOUNT_REQUIRED, {
    min: 0.01,
    rangeMessage: M.AMOUNT_POSITIVE,
  }),
  remarks: nullableText({ max: 500, maxMessage: M.REMARKS_MAX }),
});

export type RefundFormValues = z.input<typeof refundRequestSchema>;
export type RefundSubmitValues = z.output<typeof refundRequestSchema>;
