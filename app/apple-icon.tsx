import { appIcon } from "@/lib/brandImage";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Used when the game is added to an iPhone's home screen. */
export default function AppleIcon() {
  return appIcon(size.width);
}
