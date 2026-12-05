// Messages between the popup and the service worker. Every API call runs in the worker (Origin rule, AGENTS.md).
export type Role = "teacher" | "student";

export type Fail = {
  status: number; // 0 = network failure
  code?: string;
  fieldCode?: string;
  message?: string;
  requestId?: string;
  retryAfter?: number | null;
};

export type Mod = {
  id: string;
  title: string;
  targetLang: string;
  l1Lang: string;
  published: boolean;
};

export type InitReply =
  | { state: "signedOut" }
  | { state: "unusable"; reason: "pending" | "admin" | "email" }
  | { state: "noModules"; role: Role }
  | {
      state: "ready";
      role: Role;
      modules: Mod[];
      phrase: string;
      sentence: string;
    }
  | { state: "error"; fail: Fail };

export type Added = {
  kind: string;
  definition: string;
  translation: string | null;
  exampleSentence: string;
};

export type FillReply =
  | { state: "confirm" }
  | { state: "added"; chunk: Added }
  | { state: "error"; fail: Fail };

export type Request =
  | { type: "init"; keepSelection?: boolean }
  | {
      type: "fill";
      role: Role;
      moduleId: string;
      phrase: string;
      sentence: string;
      key: string;
      confirmed: boolean;
    };
