import { api, ApiError } from "@/src/api";
import { createOfflineQueue, isTempId, QueueOp } from "@/src/offline-queue";
import { storage } from "@/src/utils/storage";

// Kunci diawali "cache_" supaya ikut terhapus saat keluar akun (data akun lain tidak boleh bocor).
const QUEUE_KEY = "cache_offline_queue";

async function execute(op: QueueOp, resolveId: (id: string) => string): Promise<string | void> {
  // Id sementara yang belum punya id asli berarti operasi "add"-nya gagal/dibuang: operasi ini tidak bisa dijalankan.
  const target = (id: string) => {
    const real = resolveId(id);
    if (isTempId(real)) throw new ApiError("Item belum tersimpan di server.", false, 400);
    return real;
  };
  switch (op.kind) {
    case "favorite": await api.toggleFavorite(op.recipeId); return;
    case "addPantry": return (await api.addPantry(op.item)).id;
    case "deletePantry": await api.deletePantry(target(op.targetId)); return;
    case "addShopping": return (await api.addShopping(op.item)).id;
    case "toggleShopping": await api.toggleShopping(target(op.targetId)); return;
    case "deleteShopping": await api.deleteShopping(target(op.targetId)); return;
  }
}

export const offlineQueue = createOfflineQueue({
  store: storage as never,
  key: QUEUE_KEY,
  execute,
  isOffline: (error) => !(error instanceof ApiError) || error.offline,
});
