/* Project VDRW. Change CHG-VDRW-20270102-002. A stand-in for the Cloudflare D1 database, in memory, for tests and the local try. */
import { DatabaseSync } from "node:sqlite";
export function memoryD1() {
  const sql = new DatabaseSync(":memory:");
  const prepare = query => {
    let args = [];
    const s = {
      bind: (...a) => { args = a; return s; },
      first: async () => sql.prepare(query).all(...args)[0] || null,
      run: async () => { sql.prepare(query).run(...args); },
      all: async () => ({ results: sql.prepare(query).all(...args) })
    };
    return s;
  };
  return { prepare, batch: async list => { for (const s of list) await s.run(); } };
}
