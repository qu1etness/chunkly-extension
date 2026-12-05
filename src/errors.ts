import type { Fail, Role } from "./types";

export type Shown = {
  text: string;
  link?: { label: string; path: string };
  reloadModules?: boolean;
};

/** Fixed copy from DESIGN.md. Branches on status and `code`, never on text. */
export function describeFail(f: Fail, role: Role): Shown {
  const ref = f.requestId ? ` Reference: ${f.requestId}` : "";
  if (f.status === 0)
    return {
      text: "Could not reach Chunkly. Check your connection and try again.",
    };
  if (f.status === 401)
    return {
      text: "Log in to Chunkly to add phrases.",
      link: { label: "Log in", path: "/login" },
    };
  if (f.status === 402)
    return role === "teacher"
      ? {
          text: "You have reached your limit for this action.",
          link: { label: "Upgrade", path: "/billing" },
        }
      : {
          text: "You have used this month's AI fills. Get more with Plus.",
          link: { label: "Upgrade", path: "/learn/billing" },
        };
  if (f.code === "email_required")
    return {
      text: "Add an email to your Chunkly account to use AI fill.",
      link: { label: "Open Chunkly", path: "/" },
    };
  if (f.code === "forbidden_role")
    return {
      text: "Finish setting up your Chunkly account first.",
      link: { label: "Open Chunkly", path: "/" },
    };
  if (f.status === 404)
    return {
      text: "This module does not exist any more. Pick another one.",
      reloadModules: true,
    };
  if (f.status === 409 && f.code === "conflict")
    return { text: "This module is still being built. Try again in a minute." };
  if (f.status === 422)
    return f.fieldCode === "limit_reached"
      ? {
          text: "This module is full or has used all 75 AI fills. Pick another module.",
        }
      : { text: f.message || `Something went wrong. Try again.${ref}` };
  if (f.status === 429 || f.code === "rate_limited") {
    const n = Math.max(1, Math.ceil((f.retryAfter ?? 60) / 60));
    return {
      text: `You have used AI fill a lot this hour. Try again in ${n} minute${n === 1 ? "" : "s"}.`,
    };
  }
  if (f.code === "dependency_unavailable")
    return { text: `AI fill did not work this time. Nothing was used.${ref}` };
  if (f.status === 503)
    return {
      text: "We are having trouble right now. Try again in a few minutes.",
    };
  return { text: `Something went wrong. Try again.${ref}` };
}
