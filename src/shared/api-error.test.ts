import { describe, expect, it } from "vitest";
import { ApiTransportMessages } from "@/messages/common/messages";
import { ApiError } from "./api.js";

describe("ApiError message", () => {
  it("uses the JSON error body when the API sent one", () => {
    expect(
      new ApiError(400, { error: "Bid is below the current bid." }).message,
    ).toBe("Bid is below the current bid.");
  });

  it("prefers a body over the gateway copy, so a 503 with a reason keeps it", () => {
    expect(new ApiError(503, { error: "Down for maintenance." }).message).toBe(
      "Down for maintenance.",
    );
  });

  it.each([502, 503])(
    "reports %i with no body as an outage, not as a code",
    (status) => {
      expect(new ApiError(status, null).message).toBe(
        ApiTransportMessages.SERVER_UNREACHABLE,
      );
    },
  );

  it("distinguishes a 504 as the server being too slow", () => {
    expect(new ApiError(504, null).message).toBe(
      ApiTransportMessages.SERVER_TIMEOUT,
    );
  });

  it("keeps the status visible for a code that is a bug, not an outage", () => {
    expect(new ApiError(501, null).message).toBe(
      ApiTransportMessages.UNEXPECTED(501),
    );
    expect(new ApiError(501, null).message).toContain("501");
  });

  it("still never reads as the bare code it used to", () => {
    for (const status of [500, 501, 502, 503, 504, 505]) {
      expect(new ApiError(status, null).message).not.toBe(`API ${status}`);
    }
  });

  it("an explicit message overrides everything", () => {
    expect(new ApiError(502, null, "Bidding has closed.").message).toBe(
      "Bidding has closed.",
    );
  });
});
