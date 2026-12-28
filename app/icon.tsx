import { appIcon } from "@/lib/brandImage";

const SIZES = [192, 512];

/** Served at /icon/192 and /icon/512, the two sizes the manifest needs. */
export function generateImageMetadata() {
  return SIZES.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: "image/png",
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  return appIcon(Number(await id));
}
