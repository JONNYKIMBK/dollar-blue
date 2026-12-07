import { connection } from "next/server";
import { SHARE_CARD_ALT, renderSocialCardResponse } from "@/lib/share-card";

export const alt = SHARE_CARD_ALT;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default async function OpenGraphImage() {
  await connection();
  return renderSocialCardResponse("/opengraph-image");
}
