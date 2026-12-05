import { api } from "./api";
import type { Problem } from "./generated/schema";
import { sentenceAround } from "./sentence";
import type { Fail, FillReply, InitReply, Mod, Request } from "./types";

// Every API call runs here, so its Origin is chrome-extension://<id> (allow-listed by the API).
type Result<T> = { data?: T; error?: unknown; response: Response };

function toFail(r: Result<unknown>): Fail {
  const p = r.error as Problem | undefined;
  const field = p?.errors?.[0];
  return {
    status: r.response.status,
    code: p?.code,
    fieldCode: field?.code,
    message: field?.message,
    requestId: p?.requestId,
    retryAfter: p?.retryAfterSeconds,
  };
}

/** On 403 csrf_failed, GET /v1/me re-issues the cookie; then retry once. */
async function call<T>(run: () => Promise<Result<T>>): Promise<Result<T>> {
  const r = await run();
  if (
    r.response.status === 403 &&
    (r.error as Problem | undefined)?.code === "csrf_failed"
  ) {
    await api.GET("/v1/me");
    return run();
  }
  return r;
}

async function init(keepSelection: boolean): Promise<InitReply> {
  const stored = await chrome.storage.session.get("selection");
  if (!keepSelection) await chrome.storage.session.remove("selection");
  const sel = (stored.selection ?? {}) as {
    phrase?: string;
    sentence?: string;
  };

  const me = await call(() => api.GET("/v1/me"));
  if (me.response.status === 401) return { state: "signedOut" };
  if (!me.data) return { state: "error", fail: toFail(me) };

  const { role, email } = me.data.user;
  if (role === "pending" || role === "admin")
    return { state: "unusable", reason: role };
  if (role === "student" && !email)
    return { state: "unusable", reason: "email" };

  // shortcut: first page only (nextCursor ignored), upgrade when users report missing modules.
  const list =
    role === "teacher"
      ? await call(() => api.GET("/v1/modules"))
      : await call(() => api.GET("/v1/learn/personal-modules"));
  if (!list.data) return { state: "error", fail: toFail(list) };

  const modules: Mod[] = list.data.items.map((m) => ({
    id: m.id,
    title: m.title,
    targetLang: m.targetLang,
    l1Lang: m.l1Lang,
    published: role === "teacher" && m.status === "published",
  }));
  if (modules.length === 0) return { state: "noModules", role };
  return {
    state: "ready",
    role,
    modules,
    phrase: sel.phrase ?? "",
    sentence: sel.sentence ?? "",
  };
}

async function fill(m: Extract<Request, { type: "fill" }>): Promise<FillReply> {
  const teacher = m.role === "teacher";
  const path = { moduleId: m.moduleId };

  if (teacher && !m.confirmed) {
    const g = await call(() =>
      api.GET("/v1/modules/{moduleId}", { params: { path } }),
    );
    if (!g.data) return { state: "error", fail: toFail(g) };
    if (!g.data.aiSuggestEnabled) return { state: "confirm" };
  }

  const body = {
    phrase: m.phrase,
    ...(m.sentence ? { hint: m.sentence } : {}),
  };
  const params = { path, header: { "Idempotency-Key": m.key } };
  const s = teacher
    ? await call(() =>
        api.POST("/v1/modules/{moduleId}/chunks/suggest", { params, body }),
      )
    : await call(() =>
        api.POST("/v1/learn/personal-modules/{moduleId}/chunks/suggest", {
          params,
          body,
        }),
      );
  if (!s.data) return { state: "error", fail: toFail(s) };

  const chunk = {
    phrase: m.phrase,
    ...s.data,
    translation: s.data.translation ?? undefined,
  };
  const c = teacher
    ? await call(() =>
        api.POST("/v1/modules/{moduleId}/chunks", {
          params: { path },
          body: chunk,
        }),
      )
    : await call(() =>
        api.POST("/v1/learn/personal-modules/{moduleId}/chunks", {
          params: { path },
          body: chunk,
        }),
      );
  if (!c.response.ok) return { state: "error", fail: toFail(c) };

  const { kind, definition, translation, exampleSentence } = s.data;
  return {
    state: "added",
    chunk: { kind, definition, translation, exampleSentence },
  };
}

chrome.runtime.onMessage.addListener((message: Request, _sender, reply) => {
  const work: Promise<unknown> | null =
    message?.type === "init"
      ? init(!!message.keepSelection)
      : message?.type === "fill"
        ? fill(message)
        : null;
  if (!work) return false;
  work.then(reply, () => reply({ state: "error", fail: { status: 0 } }));
  return true; // keeps the channel open for the async reply
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "add",
    title: 'Add "%s" to Chunkly',
    contexts: ["selection"],
  });
});

// Runs in the page: the text of the block that holds the selection.
function selectionBlock(): string {
  const s = getSelection();
  let n: Node | null = s?.rangeCount
    ? s.getRangeAt(0).commonAncestorContainer
    : null;
  while (
    n &&
    !(n instanceof HTMLElement && getComputedStyle(n).display !== "inline")
  )
    n = n.parentNode;
  return (n as HTMLElement | null)?.innerText.slice(0, 3000) ?? "";
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const phrase = Array.from(info.selectionText ?? "")
    .slice(0, 120)
    .join("")
    .trim();
  let sentence = "";
  if (tab?.id !== undefined) {
    try {
      const [out] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: selectionBlock,
      });
      sentence = sentenceAround(
        String(out?.result ?? ""),
        info.selectionText ?? "",
      );
    } catch {
      // restricted pages (chrome://, store): the sentence is only a hint, go on without it
    }
  }
  await chrome.storage.session.set({ selection: { phrase, sentence } });
  await chrome.action.openPopup();
});
