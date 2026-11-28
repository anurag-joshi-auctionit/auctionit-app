# Form validation conventions

One pattern, everywhere. Written down because 46 forms have to follow it.

## The form declaration

```ts
const form = useForm<
  z.input<typeof schema>,     // what the form holds while the user types
  unknown,
  z.output<typeof schema>     // what handleSubmit receives
>({
  resolver: zodResolver(schema),
  defaultValues: emptyXValues(),
  mode: "onSubmit",
  reValidateMode: "onSubmit",
});
useClearFieldErrorOnChange(form);
```

**A form never declares its own value type.** The schema is the source. That is
what removes the hand-written `FormValues`, the `as Resolver<...>` cast and the
non-null assertion at the submit boundary — the three limbs of the old
"null-until-submit" idiom.

`mode`/`reValidateMode: "onSubmit"` pairs with `useClearFieldErrorOnChange`:
errors appear on submit, vanish when the user edits that field, and do not
re-run validation on every keystroke.

Fields that belong in the request body but not the form are added at the call
site, not bolted onto the type.

## Where rules live

- Field-level rules: compose `form-primitives.ts`. Do not rebuild
  `requiredText`/`requiredPincode`/`requiredNumber` inline.
- Copy: always a constant from `src/messages/<domain>/messages.ts`, passed as a
  parameter. Never a literal. (AGENTS.md)
- Mirror the API's rule for the same field, so a payload that passes in the
  browser passes on the server. Where the two deliberately differ — units, a
  composite versus an id — say so in a comment.

## Cross-field rules

Every cross-field rule is a **named, exported function**, never an inline
closure:

```ts
export function refineLotWindow(
  data: { lotStartTime: string; lotEndTime: string },
  ctx: z.RefinementCtx,
  now: Date = new Date(),
): void {
  if (data.lotEndTime <= data.lotStartTime) {
    ctx.addIssue({ code: "custom", path: ["lotEndTime"], message: M.LOT_END_AFTER_START });
  }
}
```

1. The first parameter is the **narrowest structural type the rule needs**,
   never `z.infer<Schema>`. That is what lets one refiner serve the create, the
   patch and the settings schema — preserve it.
2. Every issue carries an explicit `path: ["realRegisteredFieldName"]`.
   **No path-less issues, ever**: `FormMessage` cannot render a root issue,
   which is the same reason the API never puts one on the wire.
3. Time comparisons take `now: Date = new Date()` so tests are deterministic.
4. A rule implicating N fields pushes N issues, so every involved input lights
   up.
5. Refine the **object** for a composite field (e.g. `location`), so the issue
   path is the name the `FormField` is registered under. Refining
   `location.locationId` renders nothing.

## Conditional rules

For a form with phases or variants, keep the input **flat** and make the rules
conditional on a discriminant held in form state. Do not convert form state to
a discriminated union — rhf field registration and `defaultValues` get awkward.

```ts
z.object({ phase: z.enum(["identify", "verify"]), /* ... */ })
  .superRefine((d, ctx) => { if (d.phase === "verify") { /* ... */ } });
```

Validate one phase with `form.trigger([fieldsForThisPhase])`: it runs the whole
resolver and keeps only the named fields' errors.

## What stays imperative

Genuinely state-dependent guards — "no OTP has been sent yet", "pick a lot and
a bidder first" — are not field rules and should not be forced into a schema.
Everything that *is* a field rule belongs in the schema, not in a
`toast.error`.

## What stays server-only

Existence, uniqueness and anything needing a row the browser does not hold:
`kamId` exists, login name taken, client immutable after create, EMD balance,
RA-stage windows against the parent auction. These arrive as `fieldErrors` and
land on their field via `applyFormApiErrors`. A live availability check may be
shown as a **non-blocking hint** (`setError` with `type: "server"`), never as a
zod rule — it races, and a stale "available" is worse than no hint.

## Tests

One sibling `*-schema.test.ts` per schema. Test refiners **directly**, not
through a rendered form, and name each case after the message constant it
asserts — the file then reads as a specification of the rules, which is also
what the validation-rule inventory needs.

For the wiring itself, `createFormControl` exercises a real resolver with no
React and no DOM. See `src/lib/signup/signup-form-resolver.test.ts` in
auctionit-app.
