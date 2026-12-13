/* the app and its relay share one address (/r/...). Version 1.0.7 (relay hardening 13 Dec 2026).
   If the RELAY service binding is missing, answer 503 with a clean message instead of an uncaught 500.
   The binding is set in the Cloudflare dashboard (Pages project vastu-draw > Settings > Functions > Service bindings). */
export const onRequest = ({ request, env }) => {
  if (!env || !env.RELAY) {
    return new Response(JSON.stringify({ error: "relay not bound" }), {
      status: 503,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
  return env.RELAY.fetch(request);
};
