import { connection } from "next/server";
import { TODAY_CACHE_CONTROL } from "@/lib/quotes";
import {
  SHARE_CARD_ALT,
  getShareCardData,
  renderShareCardFallbackImage,
  renderShareCardImage,
} from "@/lib/share-card";

export const alt = SHARE_CARD_ALT;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default async function OpenGraphImage() {
  await connection();

  const result = await getShareCardData("/opengraph-image");
  if (!result.ok) {
    return renderShareCardFallbackImage({
      "Cache-Control": "no-store",
    });
  }

  return renderShareCardImage(result.data, {
    "Cache-Control": TODAY_CACHE_CONTROL,
  });
}
