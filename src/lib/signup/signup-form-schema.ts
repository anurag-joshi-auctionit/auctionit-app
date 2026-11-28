import { z } from "zod";
import {
  BiddersInfoMessages,
  BiddersValidationMessages as V,
} from "@/messages/bidders/messages";
import {
  nonEmptyArray,
  requiredEmail,
  requiredGstin,
  requiredIndianPhone,
  requiredLocation,
  requiredPan,
  requiredPincode,
  requiredText,
} from "@/lib/validation/form-primitives";

export const SIGNUP_STEPS = [
  {
    key: "company",
    label: "Company Information",
    description: "Company details, tax IDs, and materials",
  },
  {
    key: "user",
    label: "User Information",
    description: BiddersInfoMessages.CREDENTIALS_WILL_BE_EMAILED,
  },
] as const;

export const SIGNUP_COMPANY_STEP_FIELDS = [
  "companyName",
  "gstin",
  "pan",
  "location",
  "pincode",
  "materials",
] as const;

export const SIGNUP_USER_STEP_FIELDS = [
  "name",
  "userLoginName",
  "emailId",
  "phoneNumber",
] as const;

/**
 * Mirrors the API's bidderSignupSchema (src/lib/bidders/schemas.ts) field for
 * field, so a payload that passes here passes there. The server stays
 * authoritative for everything the browser cannot know - username and email
 * uniqueness, and whether the chosen location still exists.
 *
 * Max lengths carry explicit copy because the API leaves them to zod's
 * defaults; the client prevents those submissions anyway, so the user never
 * sees the server's wording for them.
 */
export const signupSchema = z.object({
  companyName: requiredText(V.COMPANY_NAME_REQUIRED, {
    max: 100,
    maxMessage: V.COMPANY_NAME_MAX,
  }),
  name: requiredText(V.NAME_REQUIRED, { max: 100, maxMessage: V.NAME_MAX }),
  userLoginName: requiredText(V.USERNAME_REQUIRED, {
    max: 50,
    maxMessage: V.USERNAME_MAX,
  }),
  emailId: requiredEmail(V.EMAIL_REQUIRED, V.INVALID_EMAIL, {
    max: 250,
    maxMessage: V.EMAIL_MAX,
  }),
  phoneNumber: requiredIndianPhone(V.PHONE_REQUIRED, V.INVALID_PHONE),
  location: requiredLocation(V.LOCATION_REQUIRED),
  pincode: requiredPincode(V.PINCODE_REQUIRED, V.INVALID_PINCODE),
  gstin: requiredGstin(V.GSTIN_REQUIRED, V.INVALID_GSTIN),
  pan: requiredPan(V.PAN_REQUIRED, V.INVALID_PAN),
  materials: nonEmptyArray(
    z.number().int().positive(),
    V.MATERIALS_REQUIRED,
  ),
});

/** What the form holds while the user types. */
export type SignupFormValues = z.input<typeof signupSchema>;

/** What handleSubmit receives: trimmed, normalised, narrowed. */
export type SignupSubmitValues = z.output<typeof signupSchema>;

export type SignupRequestBody = Omit<SignupSubmitValues, "location"> & {
  locationId: number;
};

export function signupStepIndexForField(formPath: string): number {
  if (
    (SIGNUP_COMPANY_STEP_FIELDS as readonly string[]).includes(formPath) ||
    formPath === "locationId"
  ) {
    return 0;
  }
  return 1;
}

export function emptySignupFormValues(): SignupFormValues {
  return {
    companyName: "",
    name: "",
    userLoginName: "",
    emailId: "",
    phoneNumber: "",
    location: {
      locationId: null,
      city: null,
      state: null,
      country: null,
    },
    pincode: "",
    gstin: "",
    pan: "",
    materials: [],
  };
}

/**
 * Takes the schema's OUTPUT, so trimming, upper-casing and lower-casing have
 * already happened. The only thing left is the shape difference the API and
 * the form genuinely disagree on: a `location` composite versus a `locationId`.
 */
export function toSignupRequestBody(v: SignupSubmitValues): SignupRequestBody {
  const { location, ...rest } = v;
  // requiredLocation guarantees a positive id, so this is narrowing, not a cast
  // past a possible null.
  return { ...rest, locationId: location.locationId as number };
}
