import { describe, expect, it } from "vitest";
import { auctionTypeLabel } from "./auction-type";

describe("auctionTypeLabel", () => {
  it("title-cases the type", () => {
    expect(auctionTypeLabel("forward")).toBe("Forward");
    expect(auctionTypeLabel("REVERSE")).toBe("Reverse");
  });
  it("returns null when empty", () => {
    expect(auctionTypeLabel(null)).toBeNull();
    expect(auctionTypeLabel(" ")).toBeNull();
  });
});
