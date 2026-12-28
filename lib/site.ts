import { MAX_PLAYERS, MIN_PLAYERS } from "@/lib/game/constants";

/** Where the game is hosted: chat apps need full addresses for preview images. */
export const SITE_URL = "https://sanjith-mafia.vercel.app";
export const SITE_NAME = "Mafia";
export const SITE_TITLE = `${SITE_NAME} — a party game for ${MIN_PLAYERS}–${MAX_PLAYERS} players`;
export const SITE_DESCRIPTION = "Join a room on your own phone and find the mafia before they find you.";

/** `--color-ink` from globals.css, for places that can't read CSS variables. */
export const INK = "#0b0908";
