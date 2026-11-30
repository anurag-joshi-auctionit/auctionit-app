import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Every field that can carry a validation error must have an element that
 * RENDERS it. A schema issue at the right path with nothing to display it is
 * worse than no validation at all: the submit is refused and the user is told
 * nothing. It is also invisible to every other kind of test we have — the
 * schema suites assert the issue is produced at the correct path, and they
 * pass whether or not a human could ever see the result.
 *
 * This repo had NO violations when the check was introduced, so it is purely
 * preventive here. The sibling copy in auctionit-admin was written after six
 * live bugs of exactly this shape were found there, including one where a
 * required field rendered no message and its input was `disabled readOnly`,
 * making the record impossible to create — Save did nothing, silently. Note
 * that a field's error can arrive from the server as readily as from the
 * schema: `applyFormApiErrors` calls `setError` for any path it recognises and
 * deliberately does NOT toast those, so a recognised path with nothing to
 * render it is silent by construction.
 *
 * So this is a static check over the JSX rather than a rendered-DOM test: it
 * needs no jsdom, runs in milliseconds, and covers every form at once.
 *
 * DELIBERATELY NO ALLOWLIST. The tempting exemption is "this field is a
 * boolean, it cannot fail" — that claim was false for `isActive` above, and a
 * field's error can arrive from the server as easily as from the schema.
 * `FormMessage` and `FieldError` both render `null` when there is no error, so
 * adding one is free; asserting a field is safe is not.
 */

const SRC = fileURLToPath(new URL("../../", import.meta.url));

/**
 * Floors measured against this repo, so that a broken walk or a renamed JSX
 * part cannot make the assertions below vacuously true by matching nothing.
 * Raise them freely; they are a smoke alarm, not a budget.
 *
 * These four numbers are the only part of this file that differs between
 * auctionit-admin and auctionit-app — keep the rest identical.
 */
const FLOORS = {
  tsxFiles: 100,
  filesWithFormItem: 5,
  formItemsWithControl: 20,
  // Zero on purpose: this repo's only `<Controller>` is the one inside
  // `FormField` itself, which is excluded below. The rule is kept so a new
  // bare Controller cannot arrive without a message element.
  bareControllers: 0,
};

/** The primitives themselves define and compose these parts. */
const EXCLUDED_DIRS = ["components/ui"];

/** Anything that puts a field's error on screen. */
const RENDERS_A_MESSAGE = /<(?:FormMessage|FieldError)[\s/>]/;

function tsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const rel = relative(SRC, full).replaceAll("\\", "/");
      if (EXCLUDED_DIRS.some((d) => rel === d || rel.startsWith(`${d}/`))) {
        continue;
      }
      out.push(...tsxFiles(full));
    } else if (entry.name.endsWith(".tsx") && !entry.name.includes(".test.")) {
      out.push(full);
    }
  }
  return out;
}

/**
 * End of an opening JSX tag that starts at `start`. Tracks `{}` depth and
 * quotes so a `>` inside an attribute expression (`render={() => (...)}`,
 * `className={x > 1 ? …}`) does not end the tag early.
 */
function openingTagEnd(
  src: string,
  start: number,
  tag: string,
): { end: number; selfClosing: boolean } | null {
  let depth = 0;
  let quote: string | null = null;
  for (let i = start + tag.length + 1; i < src.length; i++) {
    const char = src[i]!;
    if (quote) {
      if (char === quote && src[i - 1] !== "\\") quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
    } else if (char === "{") {
      depth++;
    } else if (char === "}") {
      depth--;
    } else if (char === ">" && depth === 0) {
      return { end: i + 1, selfClosing: src[i - 1] === "/" };
    }
  }
  return null;
}

/** Index just past the `</tag>` matching an element whose body starts at `bodyStart`. */
function closingTagEnd(
  src: string,
  bodyStart: number,
  tag: string,
): number | null {
  const open = new RegExp(`<${tag}[\\s>]`, "g");
  const close = new RegExp(`</${tag}>`, "g");
  let depth = 1;
  let pos = bodyStart;
  for (;;) {
    open.lastIndex = pos;
    close.lastIndex = pos;
    const nextOpen = open.exec(src);
    const nextClose = close.exec(src);
    if (!nextClose) return null;
    if (nextOpen && nextOpen.index < nextClose.index) {
      depth++;
      pos = nextOpen.index + 1;
      continue;
    }
    depth--;
    if (depth === 0) return nextClose.index + tag.length + 3;
    pos = nextClose.index + 1;
  }
}

type Element = { start: number; end: number; text: string; line: number };

/**
 * Every `<tag>` element in `src`, as full text INCLUDING the opening tag.
 * Including it is essential for `Controller`, whose children live inside its
 * `render` prop rather than in its body — the first version of this scan
 * excluded the opening tag and so reported every `Controller` as having no
 * message, including the ones that do.
 */
function elements(src: string, tag: string): Element[] {
  const found: Element[] = [];
  const re = new RegExp(`<${tag}[\\s>]`, "g");
  let match: RegExpExecArray | null;
  while ((match = re.exec(src))) {
    const opening = openingTagEnd(src, match.index, tag);
    if (!opening) continue;
    const end = opening.selfClosing
      ? opening.end
      : closingTagEnd(src, opening.end, tag);
    if (end == null) continue;
    found.push({
      start: match.index,
      end,
      text: src.slice(match.index, end),
      line: src.slice(0, match.index).split("\n").length,
    });
  }
  return found;
}

/**
 * `text` with any nested `<tag>` elements removed, so an inner element's
 * message is not credited to the outer one. `FormItem`s nest in the repeater
 * rows, and a child row's `FormMessage` says nothing about its parent.
 */
function withoutNested(text: string, tag: string): string {
  let rest = text;
  // Skip the outermost element's own opening tag before looking for nested ones.
  const first = openingTagEnd(rest, 0, tag);
  if (!first) return rest;
  let out = rest.slice(0, first.end);
  rest = rest.slice(first.end);
  for (const nested of elements(rest, tag).reverse()) {
    rest = rest.slice(0, nested.start) + rest.slice(nested.end);
  }
  return out + rest;
}

const FILES = tsxFiles(SRC);
const rel = (file: string) => relative(SRC, file).replaceAll("\\", "/");

describe("every field that can error has an element that renders it", () => {
  it("finds the form components to check", () => {
    // Guards against the walk silently matching nothing, which would make
    // every assertion below vacuously true.
    expect(FILES.length).toBeGreaterThanOrEqual(FLOORS.tsxFiles);
    const withFormItem = FILES.filter((f) =>
      readFileSync(f, "utf8").includes("<FormItem"),
    );
    expect(withFormItem.length).toBeGreaterThanOrEqual(
      FLOORS.filesWithFormItem,
    );
  });

  it("FormItem: a control is always accompanied by a message element", () => {
    const offenders: string[] = [];
    let checked = 0;

    for (const file of FILES) {
      const src = readFileSync(file, "utf8");
      if (!src.includes("<FormItem")) continue;
      for (const item of elements(src, "FormItem")) {
        const own = withoutNested(item.text, "FormItem");
        // A FormItem with no control is a layout wrapper, not a field.
        if (!/<FormControl[\s/>]/.test(own)) continue;
        checked++;
        if (!RENDERS_A_MESSAGE.test(own)) {
          const field = /name=\{?[`"']([^`"'}]+)/.exec(own)?.[1] ?? "?";
          offenders.push(`${rel(file)}:${item.line} (field: ${field})`);
        }
      }
    }

    expect(checked).toBeGreaterThanOrEqual(FLOORS.formItemsWithControl);
    expect(
      offenders,
      "Add <FormMessage /> (or <FieldError errors={[fieldState.error]} />) " +
        "inside each FormItem listed. Both render null when there is no " +
        "error, so this costs nothing when the field is valid. In a flex-row " +
        "FormItem, add `flex-wrap` to the FormItem and " +
        'className="basis-full" to the message so it wraps below the row.',
    ).toEqual([]);
  });

  it("Controller: a bare Controller renders its own error", () => {
    // `FormField` supplies FormItem/FormMessage context; a bare `Controller`
    // does not, so `FormMessage` would throw and `FieldError` is the only
    // option. This is the shape that hid 12 messages in stage-setup-panel.
    const offenders: string[] = [];
    let checked = 0;

    for (const file of FILES) {
      const src = readFileSync(file, "utf8");
      if (!src.includes("<Controller")) continue;
      for (const controller of elements(src, "Controller")) {
        checked++;
        if (!RENDERS_A_MESSAGE.test(controller.text)) {
          const field =
            /name=\{?[`"']([^`"'}]+)/.exec(controller.text)?.[1] ?? "?";
          offenders.push(`${rel(file)}:${controller.line} (field: ${field})`);
        }
      }
    }

    expect(checked).toBeGreaterThanOrEqual(FLOORS.bareControllers);
    expect(
      offenders,
      "A bare <Controller> has no FormItem context, so add " +
        "<FieldError errors={[fieldState.error]} /> next to the control and " +
        "take `fieldState` from the render prop. Prefer <FormField> inside a " +
        "<Form>, which wires this up for you.",
    ).toEqual([]);
  });
});
