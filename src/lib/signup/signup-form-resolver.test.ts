/**
 * Integration test for the pilot's wiring, without React or a DOM.
 *
 * The schema test proves the rules; this proves the three things that only
 * break at the form layer:
 *   1. zodResolver attaches errors at the paths the FormFields are registered
 *      under, so FormMessage can render them
 *   2. handleSubmit receives z.output (normalised), not z.input
 *   3. a server error and the async username hint coexist, and editing a field
 *      clears its error without re-running validation
 *
 * This is what makes the convention copyable to the other 52 forms.
 */
import { createFormControl } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { describe, expect, it, vi } from "vitest";
import { BiddersValidationMessages as V } from "@/messages/bidders/messages";
import {
  emptySignupFormValues,
  signupSchema,
  toSignupRequestBody,
  type SignupFormValues,
  type SignupSubmitValues,
} from "./signup-form-schema";

const makeForm = (values: SignupFormValues = emptySignupFormValues()) =>
  createFormControl<SignupFormValues, unknown, SignupSubmitValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: values,
    mode: "onSubmit",
    reValidateMode: "onSubmit",
  });

const filled = (): SignupFormValues => ({
  companyName: "Acme Steel",
  name: "Asha Rao",
  userLoginName: "asha",
  emailId: "  ASHA@ACME.COM ",
  phoneNumber: "9876543210",
  location: { locationId: 7, city: "Pune", state: "MH", country: "IN" },
  pincode: "411001",
  gstin: "22aaaaa0000a1z5",
  pan: "abcde1234f",
  materials: [1],
});

describe("zodResolver wiring", () => {
  it("blocks submit on an empty form and attaches an error to every field", async () => {
    const { formControl: form } = makeForm();
    const onValid = vi.fn();
    await form.handleSubmit(onValid)({
      preventDefault: () => {},
      persist: () => {},
    } as never);

    expect(onValid, "submit must not reach the handler").not.toHaveBeenCalled();

    const FIELDS = [
      "companyName", "emailId", "gstin", "location", "materials",
      "name", "pan", "phoneNumber", "pincode", "userLoginName",
    ] as const;
    const missing = FIELDS.filter((f) => !form.getFieldState(f).error);
    expect(missing, "every field should carry an inline error").toEqual([]);

    // the location error must sit on the composite, not the inner id
    expect(form.getFieldState("location").error?.message).toBe(V.LOCATION_REQUIRED);
    expect(form.getFieldState("companyName").error?.message).toBe(V.COMPANY_NAME_REQUIRED);
    expect(
      form.getFieldState("location.locationId" as never).error,
      "an error here would render nothing",
    ).toBeUndefined();
  });

  it("passes z.output to the submit handler, already normalised", async () => {
    const { formControl: form } = makeForm(filled());
    let received: SignupSubmitValues | null = null;
    await form.handleSubmit((values) => {
      received = values;
    })({ preventDefault: () => {}, persist: () => {} } as never);

    expect(received).not.toBeNull();
    const v = received as unknown as SignupSubmitValues;
    expect(v.emailId).toBe("asha@acme.com");
    expect(v.pan).toBe("ABCDE1234F");
    expect(v.gstin).toBe("22AAAAA0000A1Z5");
    // and the body builder only has the location -> locationId shape left to do
    expect(toSignupRequestBody(v).locationId).toBe(7);
  });

  it("reports a single bad field while leaving the rest clean", async () => {
    const { formControl: form } = makeForm({ ...filled(), pan: "NOPE" });
    await form.handleSubmit(() => {})({
      preventDefault: () => {},
      persist: () => {},
    } as never);
    expect(form.getFieldState("pan").error?.message).toBe(V.INVALID_PAN);
    for (const clean of ["companyName", "emailId", "gstin", "location", "materials"] as const) {
      expect(form.getFieldState(clean).error, clean).toBeUndefined();
    }
  });
});

describe("server errors and the async username hint coexist", () => {
  it("keeps a type:'server' username error until the user edits the field", async () => {
    const { formControl: form } = makeForm(filled());

    // what the live availability check does
    form.setError("userLoginName", { type: "server", message: "This username is already taken." });
    expect(form.getFieldState("userLoginName").error?.message).toBe(
      "This username is already taken.",
    );

    // a failed submit elsewhere must not wipe it
    form.setError("pan", { type: "custom", message: V.INVALID_PAN });
    expect(form.getFieldState("userLoginName").error?.type).toBe("server");

    // editing the field clears it (the useClearFieldErrorOnChange contract)
    const sub = form.watch((_, info) => {
      if (info.type === "change" && info.name) {
        const { error } = form.getFieldState(info.name as "userLoginName");
        if (error) form.clearErrors(info.name as "userLoginName");
      }
    });
    const { onChange } = form.register("userLoginName");
    onChange({ target: { value: "asha2", name: "userLoginName" }, type: "change" });
    expect(form.getFieldState("userLoginName").error).toBeUndefined();
    sub.unsubscribe();
  });
});
