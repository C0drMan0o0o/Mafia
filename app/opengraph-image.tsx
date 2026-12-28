import { ImageResponse } from "next/og";
import { COLORS, FONTS, GLOW } from "@/lib/brandImage";
import { MAX_PLAYERS, MIN_PLAYERS } from "@/lib/game/constants";

export const alt = "Mafia. Someone at this table is lying.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The card chat apps show for a shared link. Everything sits in the middle, as some crop it to a square. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: GLOW,
          color: COLORS.bone,
          fontFamily: "Playfair",
        }}
      >
        <div style={{ fontSize: 30, letterSpacing: 4, color: COLORS.parchment }}>
          {`A party game for ${MIN_PLAYERS}–${MAX_PLAYERS} players`}
        </div>
        <div style={{ display: "flex", fontSize: 250, fontStyle: "italic", lineHeight: 1.2 }}>
          <span>Maf</span>
          <span style={{ color: COLORS.ember }}>i</span>
          <span>a</span>
        </div>
        <div style={{ fontSize: 40, color: COLORS.parchment }}>Someone at this table is lying.</div>
      </div>
    ),
    { ...size, fonts: FONTS },
  );
}
