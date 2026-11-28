# Validation error envelope

The one contract between this app and the API.

Nothing else crosses the boundary: there is no shared package, no shared types
and no shared schemas, and the backend is planned to be rewritten in Go. So this
shape cannot be expressed as TypeScript either side imports — it has to be a
written specification the server is built to satisfy and the client asserts
against.

A copy of this file lives in every repo. They are expected to stay identical;
keep it under two pages so that stays reviewable by eye.

## 1. Statuses

- **400** — the request failed validation.
- **409** — a conflict attributable to one or more fields (login name taken,
  duplicate code).

Both carry the identical body. A server **may** include `fieldErrors` on any
other status and the client must honour it — `getValidationErrorBody` accepts an
explicit `fieldErrors` on any status, and otherwise only treats 400 and 409 as
validation responses.

## 2. Body

```json
{ "error": "string", "fieldErrors": { "path": ["message", "..."] } }
```

- `error` is always present, always human-readable, never a machine code.
- `fieldErrors` is always present on 400/409. It may be `{}`.

## 3. Path syntax

Dot-joined. An object property contributes its name **as it appears in the
request JSON**. An array element contributes its decimal index, with no
brackets.

```
companyInfo.pan
plantLocations.0.kamId
```

Unlimited nesting. No leading or trailing dot, and no segment contains a `.`.

```
^[A-Za-z_][A-Za-z0-9_]*(\.(?:[A-Za-z_][A-Za-z0-9_]*|\d+))*$
```

## 4. No root-level issues on the wire

A rule that is not attributable to a single field either

- picks a representative field path — by convention the first field of the
  implicated group — or
- is delivered in `error` with `fieldErrors: {}`.

Never a path-less entry, and never an invented `_root` or `""` key: no client
knows such a key, so the message would be dropped silently. The API enforces
this in `zodValidationErrorBody`, which promotes a root-level issue into `error`.

## 5. Message arrays

Non-empty and order-significant. Element 0 is what the UI displays.

## 6. One shape for every 400 and 409

No `{ "error": ... }`-only validation responses. A 400 with nothing to attach
to a field still sends `fieldErrors: {}`.

## 7. Client obligation

An unrecognised path must be **surfaced**, never silently dropped.
`applyFormApiErrors` toasts any key it cannot land on a field, and
`isKnownFormField` walks the whole dotted path so a path that cannot render is
correctly treated as unrecognised.

## Enforcement

| What | Where |
|---|---|
| Body shape and path syntax, at runtime in dev | `src/lib/api/validation-envelope.ts` |
| Server paths resolve to real form fields | `src/lib/api/form-field-coverage.test.ts` |
| Clause 4, server side | `auctionit-api/src/lib/validation-error.test.ts` |
