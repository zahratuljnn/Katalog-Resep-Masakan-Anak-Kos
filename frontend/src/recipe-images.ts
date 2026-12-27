import { ImageSourcePropType } from "react-native";

// Setiap ID resep diarahkan ke satu gambar lokal di frontend/assets/images.
// Ganti file JPG dengan foto milikmu, tetapi pertahankan nama filenya.
const recipeImages: Record<string, ImageSourcePropType> = {
  "nasi-goreng-kos": require("../assets/images/nasi-goreng-kos.jpg"),
  "mie-telur-kornet": require("../assets/images/mie-telur-kornet.jpg"),
  "telur-geprek-sambal": require("../assets/images/telur-geprek-sambal.jpg"),
  "tumis-kangkung": require("../assets/images/tumis-kangkung.jpg"),
  "nasi-telur-kecap": require("../assets/images/nasi-telur-kecap.jpg"),
  "ayam-kecap-mini": require("../assets/images/ayam-kecap-mini.jpg"),
  "sup-telur-tomat": require("../assets/images/sup-telur-tomat.jpg"),
  "tuna-sambal-matah": require("../assets/images/tuna-sambal-matah.jpg"),
  "roti-panggang-pisang": require("../assets/images/roti-panggang-pisang.jpg"),
  "tahu-saus-tiram": require("../assets/images/tahu-saus-tiram.jpg"),
  "makaroni-telur": require("../assets/images/makaroni-telur.jpg"),
  "sarden-pedas": require("../assets/images/sarden-pedas.jpg"),
  "bubur-oat-gurih": require("../assets/images/bubur-oat-gurih.jpg"),
  "capcay-kilat": require("../assets/images/capcay-kilat.jpg"),
  "pisang-cokelat-teflon": require("../assets/images/pisang-cokelat-teflon.jpg"),
  "tempe-oseng-kecap": require("../assets/images/tempe-oseng-kecap.jpg"),
  "soto-mie-sederhana": require("../assets/images/soto-mie-sederhana.jpg"),
  "salad-tuna-jagung": require("../assets/images/salad-tuna-jagung.jpg"),
  "omelet-sayur": require("../assets/images/omelet-sayur.jpg"),
};

export function getRecipeImage(recipeId: string): ImageSourcePropType | undefined {
  return recipeImages[recipeId];
}
