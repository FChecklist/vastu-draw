/* Project VDRW. Change CHG-VDRW-20270102-002. Cloudflare Pages Function for /api/auth/start, /verify, /me and /health. All logic is in _lib/signin.mjs. */
import { handle } from "../../_lib/signin.mjs";
export const onRequest = context => handle(context.request, context.env);
