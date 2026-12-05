import { describeFail } from "./errors";
import type {
  Added,
  Fail,
  FillReply,
  InitReply,
  Mod,
  Request,
  Role,
} from "./types";

declare const __APP_URL__: string;

const app = document.getElementById("app") as HTMLElement;
app.setAttribute("role", "status");

// All API text goes through textContent, never innerHTML.
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = "",
  text = "",
  ...kids: Node[]
) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  e.append(...kids);
  return e;
}
const open = (path: string) =>
  void chrome.tabs.create({ url: `${__APP_URL__}${path}` });
function button(label: string, onClick: () => void, cls = "btn") {
  const b = el("button", cls, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}
function label(text: string, forId: string) {
  const l = el("label", "", text);
  l.htmlFor = forId;
  return l;
}
function screen(...kids: Node[]) {
  const logo = el("img");
  logo.src = "icons/favicon-48x48.png";
  logo.alt = "";
  const brand = el("div", "brand", "Chunkly");
  brand.prepend(logo);
  app.replaceChildren(brand, ...kids);
  (app.querySelector("textarea, button") as HTMLElement | null)?.focus();
}
const text = (t: string) => el("p", "muted", t);
const send = <T>(m: Request): Promise<T> => chrome.runtime.sendMessage(m);

type Form = {
  role: Role;
  modules: Mod[];
  phrase: string;
  sentence: string;
  moduleId: string;
  key: string;
};
let form: Form;

function failNodes(fail: Fail, role: Role): { nodes: Node[]; reload: boolean } {
  const shown = describeFail(fail, role);
  const box = el("p", "error", shown.text);
  box.setAttribute("role", "alert");
  const nodes: Node[] = [box];
  if (shown.link)
    nodes.push(
      button(shown.link.label, () => open(shown.link?.path ?? "/"), "link"),
    );
  return { nodes, reload: !!shown.reloadModules };
}

async function start(keepSelection = false) {
  const checking = text("Checking your Chunkly account…");
  checking.classList.add("pulse");
  screen(checking);
  const r = await send<InitReply>({ type: "init", keepSelection });
  if (r.state === "signedOut") {
    return screen(
      text("Log in to Chunkly to add phrases."),
      button("Log in", () => open("/login")),
    );
  }
  if (r.state === "unusable") {
    const copy = {
      pending: "Finish setting up your Chunkly account first.",
      admin: "Admin accounts cannot add chunks.",
      email: "Add an email to your Chunkly account to use AI fill.",
    }[r.reason];
    return screen(
      text(copy),
      button("Open Chunkly", () => open("/"), "btn outline"),
    );
  }
  if (r.state === "noModules") {
    return screen(
      text("You have no modules yet."),
      button("Create a module", () =>
        open(r.role === "teacher" ? "/modules/new" : "/learn/modules/new"),
      ),
    );
  }
  if (r.state === "error") {
    return screen(
      ...failNodes(r.fail, "teacher").nodes,
      button("Try again", () => void start(true), "btn outline"),
    );
  }
  const lastModule = String(
    (await chrome.storage.local.get("lastModule")).lastModule,
  );
  // after a 404 the list is only reloaded: keep what the user typed
  const keep = form && keepSelection;
  form = {
    role: r.role,
    modules: r.modules,
    phrase: keep ? form.phrase : r.phrase,
    sentence: keep ? form.sentence : r.sentence,
    moduleId: r.modules.some((m) => m.id === lastModule)
      ? lastModule
      : r.modules[0].id,
    key: crypto.randomUUID(),
  };
  renderForm();
}

function renderForm(failure?: Fail) {
  const phrase = el("textarea");
  phrase.id = "phrase";
  phrase.rows = 2;
  phrase.maxLength = 120;
  phrase.value = form.phrase;
  const count = el("span", "helper", `${Array.from(form.phrase).length}/120`);
  const empty = el("p", "error", "Select or type a phrase.");
  empty.id = "phrase-error";
  empty.hidden = true;

  const moduleLabel = (m: Mod) =>
    `${m.title} · ${m.targetLang.toUpperCase()}${m.published ? " · Published" : ""}`;
  const picker = customSelect();

  const fillBtn = button("Fill with AI", () => {
    if (!form.phrase.trim()) {
      empty.hidden = false;
      phrase.setAttribute("aria-describedby", "phrase-error");
      phrase.focus();
      return;
    }
    void fill(false);
  });

  phrase.addEventListener("input", () => {
    form.phrase = phrase.value;
    form.key = crypto.randomUUID(); // a new body needs a new idempotency key
    count.textContent = `${Array.from(phrase.value).length}/120`;
    empty.hidden = true;
  });
  phrase.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      fillBtn.click();
    }
  });
  function customSelect() {
    const wrap = el("div", "select");
    const trigger = el("button", "select-trigger");
    trigger.type = "button";
    trigger.id = "module";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    const list = el("ul", "select-list");
    list.setAttribute("role", "listbox");
    list.tabIndex = -1;
    list.hidden = true;
    const opts = form.modules.map((m) => {
      const li = el("li", "select-option", moduleLabel(m));
      li.setAttribute("role", "option");
      li.dataset.id = m.id;
      return li;
    });
    list.append(...opts);

    let active = 0;
    const mark = (i: number) => {
      active = (i + opts.length) % opts.length;
      opts.forEach((o, n) => {
        o.classList.toggle("active", n === active);
        o.setAttribute("aria-selected", String(o.dataset.id === form.moduleId));
      });
      opts[active].scrollIntoView({ block: "nearest" });
    };
    const close = (refocus = true) => {
      list.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      document.body.style.minHeight = ""; // the open list may have grown the popup
      document.removeEventListener("mousedown", outside);
      if (refocus) trigger.focus();
    };
    const outside = (e: MouseEvent) => {
      if (!wrap.contains(e.target as Node)) close(false);
    };
    const choose = (i: number) => {
      const m = form.modules[i];
      form.moduleId = m.id;
      form.key = crypto.randomUUID();
      void chrome.storage.local.set({ lastModule: m.id });
      trigger.textContent = moduleLabel(m);
      close();
    };
    const openList = () => {
      list.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      mark(form.modules.findIndex((m) => m.id === form.moduleId));
      // a popup only grows with in-flow content, so reserve room for the overlay
      document.body.style.minHeight = `${list.getBoundingClientRect().bottom + 16}px`;
      list.focus();
      document.addEventListener("mousedown", outside);
    };

    trigger.textContent = moduleLabel(
      form.modules.find((m) => m.id === form.moduleId) ?? form.modules[0],
    );
    trigger.addEventListener("click", () =>
      list.hidden ? openList() : close(),
    );
    list.addEventListener("click", (e) => {
      const i = opts.indexOf(
        (e.target as HTMLElement).closest("li") as HTMLLIElement,
      );
      if (i >= 0) choose(i);
    });
    list.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") mark(active + 1);
      else if (e.key === "ArrowUp") mark(active - 1);
      else if (e.key === "Home") mark(0);
      else if (e.key === "End") mark(opts.length - 1);
      else if (e.key === "Enter" || e.key === " ") choose(active);
      else if (e.key === "Escape") close();
      else if (e.key === "Tab") close(false);
      else return;
      e.preventDefault();
    });
    wrap.append(trigger, list);
    return wrap;
  }

  const failed = failure ? failNodes(failure, form.role) : null;
  screen(
    el(
      "div",
      "group",
      "",
      el(
        "div",
        "field",
        "",
        label("Phrase", "phrase"),
        phrase,
        el(
          "div",
          "row",
          "",
          el("span", "helper", "A word or phrase, up to 120 characters."),
          count,
        ),
        empty,
      ),
      ...(form.sentence
        ? [
            el(
              "p",
              "quote helper",
              "",
              el("span", "cap", "From the sentence"),
              document.createTextNode(form.sentence),
            ),
          ]
        : []),
      el("div", "field", "", label("Add to module", "module"), picker),
      ...(failed?.nodes ?? []),
      fillBtn,
    ),
  );
  if (failed?.reload) void start(true);
  else if (!form.phrase) phrase.focus();
}

async function fill(confirmed: boolean) {
  screen(
    el(
      "div",
      "card lavender",
      "",
      el("p", "title-lg", form.phrase),
      el("p", "pulse", "Filling…"),
    ),
  );
  const r = await send<FillReply>({
    type: "fill",
    role: form.role,
    moduleId: form.moduleId,
    phrase: form.phrase.trim(),
    sentence: form.sentence,
    key: form.key,
    confirmed,
  }).catch((): FillReply => ({ state: "error", fail: { status: 0 } }));

  if (r.state === "confirm") return renderConfirm();
  if (r.state === "added") return renderAdded(r.chunk);
  renderForm(r.fail);
}

function renderConfirm() {
  screen(
    el(
      "div",
      "card yellow",
      "",
      el("h2", "title-md", "Turn on AI fill for this module?"),
      el(
        "p",
        "",
        "When the generation succeeds, it will use 1 of your AI modules this month. After that, AI fill is free for this module (up to 75 suggestions). If the generation fails, nothing is used.",
      ),
    ),
    button("Use 1 module and fill", () => void fill(true)),
    button("Cancel", () => renderForm(), "btn outline"),
  );
}

function renderAdded(chunk: Added) {
  const mod = form.modules.find((m) => m.id === form.moduleId);
  const phrase = el("p", "title-lg", form.phrase);
  phrase.lang = mod?.targetLang ?? "";
  const example = el("p", "example", chunk.exampleSentence);
  example.lang = mod?.targetLang ?? "";
  const translation = chunk.translation ? el("p", "", chunk.translation) : null;
  if (translation) translation.lang = mod?.l1Lang ?? "";

  const editPath =
    form.role === "teacher"
      ? `/modules/${form.moduleId}`
      : `/learn/modules/${form.moduleId}/edit`;
  screen(
    el(
      "div",
      "card mint",
      "",
      el("h2", "title-md", `Added to ${mod?.title ?? "your module"}`),
      phrase,
      el("span", `badge ${chunk.kind}`, chunk.kind.replace(/_/g, " ")),
      el("p", "", chunk.definition),
      ...(translation ? [translation] : []),
      example,
    ),
    button("Open in Chunkly", () => open(editPath)),
    button(
      "Add another",
      () => {
        form.phrase = "";
        form.sentence = "";
        form.key = crypto.randomUUID();
        renderForm();
      },
      "link",
    ),
  );
}

void start();
