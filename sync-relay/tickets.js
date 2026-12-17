/* Room tickets (relay 2.1.0, audit R10). A ticket is issued by the owner, shown to a user once, and admits ONE room:
   the first save of that room must carry it, and the relay binds the ticket to that room id until the room is erased.
   A ticket is 20 characters from a base32 alphabet (no I, L, O, U): 2 characters for the number n (1..20), 17 characters
   of HMAC-SHA256(TICKET_KEY, "room-ticket|" + n) (85 bits), and 1 check character. Shown as 5 groups of 4 with dashes.
   The relay stores no IP address and no ticket text: only the ticket number bound to a room id.
   This file is used by the Worker and by sync-relay/tools/make-tickets.mjs. The key never leaves the Worker secrets and the owner's machine. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";   // 32 characters: no I, L, O or U (they are easy to misread)
// The key is the secret. A key shorter than this could be guessed offline from one ticket (the HMAC input is public), so it is refused (audit R12 F-1).
export const MIN_KEY_BYTES = 32;
export function keyOk(key) { return typeof key === "string" && new TextEncoder().encode(key).length >= MIN_KEY_BYTES; }
const TAG_CHARS = 17;

function b32FromBytes(bytes, chars) {
  let bits = 0, value = 0, out = "";
  for (const b of bytes) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out.slice(0, chars);
}
async function tagFor(key, n) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`room-ticket|${n}`)));
  return b32FromBytes(mac.slice(0, 11), TAG_CHARS);
}
const valueOf = c => ALPHABET.indexOf(c);
function checkChar(body19) {
  let sum = 0;
  for (const c of body19) sum += valueOf(c);
  return ALPHABET[sum % 32];
}
// The 20-character code (no dashes) for ticket number n. Used by the owner's script.
export async function makeTicket(key, n) {
  if (!keyOk(key) || !Number.isInteger(n) || n < 1 || n > 20) throw new Error(`ticket number must be 1 to 20, and a key of at least ${MIN_KEY_BYTES} bytes is needed`);
  const head = ALPHABET[(n >> 5) & 31] + ALPHABET[n & 31];
  const body = head + (await tagFor(key, n));
  return body + checkChar(body);
}
// The shown form: 5 groups of 4 with dashes.
export const prettyTicket = code => code.match(/.{1,4}/g).join("-");
// Returns the ticket number (1..20) when the text is a valid ticket for this key, otherwise null.
// Spaces, dashes and lower case are accepted. Every failure gives the same answer: a forged or mistyped ticket is not explained.
export async function checkTicket(key, text) {
  if (!keyOk(key) || typeof text !== "string") return null;
  const code = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 20 || [...code].some(c => valueOf(c) < 0)) return null;
  if (code[19] !== checkChar(code.slice(0, 19))) return null;
  const n = (valueOf(code[0]) << 5) | valueOf(code[1]);
  if (n < 1 || n > 20) return null;
  const expected = await tagFor(key, n);
  let diff = 0;
  const got = code.slice(2, 2 + TAG_CHARS);
  for (let i = 0; i < TAG_CHARS; i++) diff |= expected.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0 ? n : null;
}
