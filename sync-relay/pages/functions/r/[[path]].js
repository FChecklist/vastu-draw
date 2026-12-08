/* the app and its relay share one address */
export const onRequest = ({ request, env }) => env.RELAY.fetch(request);
