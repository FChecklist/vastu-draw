// Owner tool (relay 2.1.0): prints the room tickets 1 to 20 for the relay's TICKET_KEY. Run it on the owner's machine.
// The codes are printed to the terminal only. Nothing is written to a file, and nothing goes into the repository.
// Usage (PowerShell):  $env:TICKET_KEY = "<the same value as the Worker secret>"; node sync-relay/tools/make-tickets.mjs
import { makeTicket, prettyTicket } from "../tickets.js";

const key = process.env.TICKET_KEY || "";
if (!key) { console.error("Set TICKET_KEY to the same value as the Worker secret first."); process.exit(1); }
for (let n = 1; n <= 20; n++) console.log(`${String(n).padStart(2, " ")}  ${prettyTicket(await makeTicket(key, n))}`);
