/* the app and its relay share one address (/r/...). Version 2.1.0 (17 Dec 2026, audit R10).
   Every answer has CORS, no-store and nosniff. A missing binding or a failed call is answered 503, never a bare 500.
   The RELAY binding and how this file is deployed are in sync-relay/README.md (DEPLOY section). */
const HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,PUT,DELETE,OPTIONS",
  "access-control-allow-headers": "content-type, x-ticket",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "content-type": "application/json",
};
const unavailable = () => new Response(JSON.stringify({ error: "relay unavailable, try later" }), { status: 503, headers: HEADERS });
export const onRequest = async ({ request, env }) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: HEADERS });
  if (!env || !env.RELAY) return new Response(JSON.stringify({ error: "relay not bound" }), { status: 503, headers: HEADERS });
  try {
    return await env.RELAY.fetch(request);
  } catch (e) {
    return unavailable();   // a failed call is said as "unavailable", with the same headers as every other answer
  }
};
