import { api } from "./api";

export type MeReply =
  | { status: number; role: string | null; name: string | null }
  | { status: 0; error: string };

// Every API call runs here, so its Origin is chrome-extension://<id> (allow-listed by the API).
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message?.type !== "me") return false;
  api.GET("/v1/me").then(
    ({ data, response }) =>
      reply({
        status: response.status,
        role: data?.user.role ?? null,
        name: data?.user.displayName ?? null,
      } satisfies MeReply),
    (error: unknown) => reply({ status: 0, error: String(error) }),
  );
  return true; // keeps the channel open for the async reply
});
