import { describe, expect, it } from "vitest";
import { describeFail } from "./errors";

describe("describeFail", () => {
  it("maps the quota by role", () => {
    expect(
      describeFail({ status: 402, code: "quota_exceeded" }, "teacher").link
        ?.path,
    ).toBe("/billing");
    expect(
      describeFail({ status: 402, code: "quota_exceeded" }, "student").link
        ?.path,
    ).toBe("/learn/billing");
  });
  it("rounds Retry-After up to whole minutes", () => {
    expect(
      describeFail({ status: 429, retryAfter: 61 }, "teacher").text,
    ).toContain("in 2 minutes");
    expect(
      describeFail({ status: 429, retryAfter: null }, "teacher").text,
    ).toContain("in 1 minute.");
  });
  it("tells a full module apart from an invalid phrase", () => {
    expect(
      describeFail({ status: 422, fieldCode: "limit_reached" }, "teacher").text,
    ).toContain("Pick another");
    expect(
      describeFail({ status: 422, message: "Too long." }, "teacher").text,
    ).toBe("Too long.");
  });
  it("asks for a reload on 404 and adds the reference to unknown errors", () => {
    expect(describeFail({ status: 404 }, "teacher").reloadModules).toBe(true);
    expect(
      describeFail({ status: 500, requestId: "r1" }, "teacher").text,
    ).toContain("Reference: r1");
  });
});
