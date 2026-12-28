import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { INK } from "./site";

/** The tokens from globals.css that the generated images use; CSS variables don't exist there. */
export const COLORS = { ink: INK, bone: "#ede4d6", parchment: "#c9bba6", ember: "#eb5a52" } as const;

/** The glow at the top of every page, in `blood`. */
export const GLOW = `radial-gradient(circle at 50% 0%, rgb(163 22 31 / 0.55), ${INK} 70%)`;

const playfair = (style: "normal" | "italic") =>
  readFile(join(process.cwd(), `node_modules/@fontsource/playfair-display/files/playfair-display-latin-400-${style}.woff`));

const [normal, italic] = await Promise.all([playfair("normal"), playfair("italic")]);

/** The app's display font. The image renderer can't read the woff2 files that `next/font` serves. */
export const FONTS = [
  { name: "Playfair", data: normal, weight: 400 as const, style: "normal" as const },
  { name: "Playfair", data: italic, weight: 400 as const, style: "italic" as const },
];

/** The square app icon. The letter stays inside the middle 80%, so Android can crop it to a circle. */
export function appIcon(size: number): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          // Capitals sit low in their line, so this lifts the letter to the middle.
          paddingBottom: size * 0.08,
          background: GLOW,
          color: COLORS.bone,
          fontFamily: "Playfair",
          fontStyle: "italic",
          fontSize: size * 0.62,
          lineHeight: 1,
        }}
      >
        M
      </div>
    ),
    { width: size, height: size, fonts: FONTS },
  );
}
