// MODE OFFLINE (tulis data): perubahan yang dibuat saat tidak ada internet disimpan di antrean,
// lalu dikirim ke backend berurutan begitu koneksi kembali. File ini murni logika (tanpa import
// aplikasi) supaya mudah diuji; penghubungnya ke API ada di offline-sync.ts.

export type PantryDraft = { name: string; quantity: string; expires_at: string; category: string };
export type ShoppingDraft = { name: string; amount: string };

export type QueueOp =
  | { id: string; kind: "favorite"; recipeId: string }
  | { id: string; kind: "addPantry"; tempId: string; item: PantryDraft }
  | { id: string; kind: "deletePantry"; targetId: string }
  | { id: string; kind: "addShopping"; tempId: string; item: ShoppingDraft }
  | { id: string; kind: "toggleShopping"; targetId: string }
  | { id: string; kind: "deleteShopping"; targetId: string };

export type NewOp = QueueOp extends infer O ? (O extends { id: string } ? Omit<O, "id"> : never) : never;

type QueueState = { ops: QueueOp[]; idMap: Record<string, string> };

export type QueueStore = {
  getItem: (key: string, fallback: any) => Promise<any>;
  setItem: (key: string, value: any) => Promise<unknown>;
};

// Mengembalikan id asli dari server untuk operasi "add" (supaya operasi berikutnya yang memakai id sementara bisa diganti).
export type Executor = (op: QueueOp, resolveId: (id: string) => string) => Promise<string | void>;

export const isTempId = (id: string) => id.startsWith("tmp-");
export const makeTempId = () => `tmp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function createOfflineQueue(opts: { store: QueueStore; key: string; execute: Executor; isOffline: (error: unknown) => boolean }) {
  const { store, key, execute, isOffline } = opts;
  let lock: Promise<unknown> = Promise.resolve();
  const exclusive = <T,>(task: () => Promise<T>): Promise<T> => {
    const run = lock.then(task, task);
    lock = run.catch(() => undefined);
    return run;
  };

  const load = async (): Promise<QueueState> => {
    const raw = await store.getItem(key, null);
    return raw && Array.isArray(raw.ops) ? { ops: raw.ops, idMap: raw.idMap ?? {} } : { ops: [], idMap: {} };
  };
  const save = (state: QueueState) => store.setItem(key, state);
  let counter = 0;

  return {
    size: async () => (await load()).ops.length,

    enqueue: (op: NewOp) =>
      exclusive(async () => {
        const state = await load();
        state.ops.push({ ...op, id: `${Date.now()}-${counter++}` } as QueueOp);
        await save(state);
      }),

    // Hapus operasi yang sudah tidak berguna, mis. item sementara dihapus sebelum sempat terkirim.
    dropWhere: (predicate: (op: QueueOp) => boolean) =>
      exclusive(async () => {
        const state = await load();
        state.ops = state.ops.filter((op) => !predicate(op));
        await save(state);
      }),

    clear: () => exclusive(() => save({ ops: [], idMap: {} })),

    // Kirim semua antrean berurutan. Berhenti di operasi pertama yang gagal karena offline.
    flush: () =>
      exclusive(async () => {
        const state = await load();
        let sent = 0;
        const resolveId = (id: string) => state.idMap[id] ?? id;
        while (state.ops.length) {
          const op = state.ops[0];
          try {
            const realId = await execute(op, resolveId);
            if (realId && (op.kind === "addPantry" || op.kind === "addShopping")) state.idMap[op.tempId] = realId;
            sent += 1;
          } catch (error) {
            if (isOffline(error)) {
              await save(state);
              return { sent, offline: true };
            }
            // Ditolak server (data tidak valid / sudah tidak ada): buang agar tidak menyumbat antrean.
          }
          state.ops.shift();
          await save(state);
        }
        state.idMap = {};
        await save(state);
        return { sent, offline: false };
      }),
  };
}
