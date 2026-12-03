import type { MeReply } from "./background";

declare const __APP_URL__: string;

const status = document.getElementById("status") as HTMLElement;
const reply: MeReply = await chrome.runtime.sendMessage({ type: "me" });

if (reply.status === 200 && "role" in reply) {
  status.textContent = `Signed in as ${reply.name ?? "(no name)"}, role ${reply.role}.`;
} else if (reply.status === 401) {
  const link = document.createElement("a");
  link.href = `${__APP_URL__}/login`;
  link.target = "_blank";
  link.textContent = "Sign in to Chunkly";
  status.replaceChildren("Not signed in. ", link);
} else {
  status.textContent = `Error ${reply.status}${"error" in reply ? `: ${reply.error}` : ""}`;
}
