import {
  createFormControl,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";
import { describe, expect, it } from "vitest";

/**
 * Mirrors `useClearFieldErrorOnChange` without React: on watch `change`,
 * clear any error for that field (client or server).
 */
function subscribeClearFieldErrorOnChange<T extends FieldValues>(
  form: ReturnType<typeof createFormControl<T>>["formControl"],
) {
  return form.watch((_, info) => {
    if (info.type !== "change" || !info.name) return;
    const name = info.name as FieldPath<T>;
    const { error } = form.getFieldState(name);
    if (error) {
      form.clearErrors(name);
    }
  });
}

describe("useClearFieldErrorOnChange semantics", () => {
  it("clears client (Zod/rules) errors when the user edits the field", () => {
    const { formControl: form } = createFormControl<{ companyName: string }>({
      defaultValues: { companyName: "" },
      mode: "onSubmit",
      reValidateMode: "onSubmit",
    });

    form.setError("companyName", {
      type: "too_small",
      message: "Company name is required.",
    });
    expect(form.getFieldState("companyName").error?.type).toBe("too_small");

    const sub = subscribeClearFieldErrorOnChange(form);
    const { onChange } = form.register("companyName");
    onChange({
      target: { value: "Acme", name: "companyName" },
      type: "change",
    });

    expect(form.getFieldState("companyName").error).toBeUndefined();
    expect(form.getValues("companyName")).toBe("Acme");
    sub.unsubscribe();
  });

  it("clears server errors when the user edits the field", () => {
    const { formControl: form } = createFormControl<{ pan: string }>({
      defaultValues: { pan: "ABCDE1234F" },
      mode: "onSubmit",
      reValidateMode: "onSubmit",
    });

    form.setError("pan", { type: "server", message: "PAN already exists" });
    expect(form.getFieldState("pan").error?.type).toBe("server");

    const sub = subscribeClearFieldErrorOnChange(form);
    const { onChange } = form.register("pan");
    onChange({
      target: { value: "ABCDE1234G", name: "pan" },
      type: "change",
    });

    expect(form.getFieldState("pan").error).toBeUndefined();
    sub.unsubscribe();
  });

  it("does not re-run validation after clear while reValidateMode is onSubmit", async () => {
    const { formControl: form } = createFormControl<{ companyName: string }>({
      defaultValues: { companyName: "" },
      mode: "onSubmit",
      reValidateMode: "onSubmit",
    });

    const valid = await form.trigger("companyName");
    // No resolver — trigger still marks empty as valid without schema.
    // Set a sticky client error as Continue would after Zod fail:
    void valid;
    form.setError("companyName", {
      type: "required",
      message: "Company name is required.",
    });

    const sub = subscribeClearFieldErrorOnChange(form);
    const { onChange } = form.register("companyName");
    onChange({
      target: { value: "x", name: "companyName" },
      type: "change",
    });

    expect(form.getFieldState("companyName").error).toBeUndefined();

    // Clearing the value does not bring the error back until next trigger.
    onChange({
      target: { value: "", name: "companyName" },
      type: "change",
    });
    expect(form.getFieldState("companyName").error).toBeUndefined();

    form.setError("companyName", {
      type: "required",
      message: "Company name is required.",
    });
    expect(form.getFieldState("companyName").error?.message).toBe(
      "Company name is required.",
    );
    sub.unsubscribe();
  });
});
