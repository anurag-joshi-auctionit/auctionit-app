/**
 * Copy for failures that carry no `{ error }` body to show.
 *
 * The API always answers with a JSON body — including its own 500s and 429s —
 * so a body-less 5xx was produced by the gateway in front of it: the request
 * never reached the application and nothing was validated. `OFFLINE` fires
 * earlier still, before any response exists at all.
 *
 * Until these existed the fallback was the literal string `API 502`, which told
 * a bidder nothing and read like a refusal from whatever screen they were on.
 *
 * There is no counterpart to the admin's `REQUEST_TIMED_OUT` because this app's
 * `ApiClient` sets no request timeout, so nothing here can raise one.
 */
export const ApiTransportMessages = {
  SERVER_UNREACHABLE:
    "The server is temporarily unreachable. Please try again in a moment.",
  SERVER_TIMEOUT: "The server took too long to respond. Please try again.",
  OFFLINE:
    "Can't reach the server. Check your internet connection and try again.",
  UNEXPECTED: (status: number) =>
    `Something went wrong (API ${status}). Please try again.`,
} as const;
