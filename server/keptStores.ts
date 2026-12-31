/* What this process keeps of the stores it showed last, so a visit to a store nobody changed does not send, open and
   clean its saved values again (server/publicStore.ts, the only one that uses it).

   Nothing here is ever shown because it is here. The database is asked on every visit, and names each saved row's mark
   (server/crypto.ts sealMarkSql: the random start and the check of its seal, new on every save, never twice the same).
   Only a row whose mark is one kept here is taken from here, so a change shows at once, whoever made it (a save, an
   order, a script, another server, a database put back from a copy), and no save has anything to clear.

   The values are kept opened, in memory only: never written anywhere, gone when the process ends. */

/** One saved row: its mark (with its account and key before it, so a row of another store is never taken for it), its
    opened text, and the last thing made of that text: by what, and with which `also` */
export type KeptRow = { readonly mark: string; readonly text: string; made?: { by: unknown; also: unknown; it: unknown } };
export type KeptRows = ReadonlyMap<string, KeptRow>;

/* The memory a row takes here with what is made of it: 3 to 7.5 bytes a letter as measured (stores of 12 to 2,000
   products, in Arabic and English, with and without long descriptions), and a little for the row itself */
const memoryOf = (r: KeptRow) => (r.text.length + 100) * 8;

export class KeptStores {
  /* the store seen longest ago first */
  private readonly stores = new Map<string, { rows: KeptRows; bytes: number }>();
  private bytes = 0;
  /** `max`: the most memory all the stores take, in bytes; the ones seen longest ago go first */
  constructor(private readonly max: number) {}

  get(name: string): KeptRows | undefined {
    return this.stores.get(name)?.rows;
  }

  /** The store's rows as the database just gave them, in place of what was kept of it. A visit still using the rows
      before holds them itself. A store too big for the whole limit is not kept. */
  put(name: string, rows: KeptRows): void {
    this.drop(name);
    let bytes = 0;
    for (const r of rows.values()) bytes += memoryOf(r);
    if (!rows.size || bytes > this.max) return;
    this.stores.set(name, { rows, bytes });
    this.bytes += bytes;
    for (const oldest of this.stores.keys()) {
      if (this.bytes <= this.max) break;
      this.drop(oldest);
    }
  }

  private drop(name: string): void {
    this.bytes -= this.stores.get(name)?.bytes ?? 0;
    this.stores.delete(name);
  }

  get size(): { stores: number; bytes: number } {
    return { stores: this.stores.size, bytes: this.bytes };
  }
}

/** make(text, also), made once for as long as this row is the saved one. What it gives may depend on these two only: so
    `make` is a function of a file, never one written on the spot. Every visit gets the same object, frozen all the way
    down: code that tries to change it stops there instead of changing what other visitors see. No row kept, or not the
    row of this text: made each time, as if nothing was kept. */
export function madeOnce<T, A extends string | null>(row: KeptRow | undefined, make: (text: string | undefined, also: A) => T, text: string | undefined, also: A): T {
  if (!row || row.text !== text) return frozen(make(text, also));
  if (row.made?.by !== make || row.made.also !== also) row.made = { by: make, also, it: frozen(make(text, also)) };
  return row.made.it as T;
}

function frozen<T>(v: T): T {
  if (v && typeof v === "object" && !Object.isFrozen(v)) Object.values(Object.freeze(v)).forEach(frozen);
  return v;
}
