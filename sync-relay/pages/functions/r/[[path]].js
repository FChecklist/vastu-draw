/* the app and its relay share one address (/r/...). Version 2.0.0 (17 Dec 2026, audit R8).
   If the RELAY service binding is missing, or the call to it fails, answer 503 with CORS and no-store, never a bare 500.
   The binding is set in the Cloudflare dashboard (Pages project vastu-draw > Settings > Functions > Service bindings). */
const HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,PUT,DELETE,OPTIONS",
  "access-control-allow-headers": "content-type",
  "cache-control": "no-store",
  "content-type": "application/json",
};
const unavailable = (status = 503) => new Response(JSON.stringify({ error: "relay unavailable, try later" }), { status, headers: HEADERS });
export const onRequest = async ({ request, env }) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: HEADERS });
  if (!env || !env.RELAY) return new Response(JSON.stringify({ error: "relay not bound" }), { status: 503, headers: HEADERS });
  try {
    return await env.RELAY.fetch(request);
  } catch (e) {
    return unavailable();   // a failed call is said as "unavailable", with the same headers as every other answer
  }
};
