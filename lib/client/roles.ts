import type { PlayerId, PlayerView, Role } from "@/lib/game/types";
import { eliminatedBy } from "@/lib/game/helpers";

interface RoleInfo {
  label: string;
  plural: string;
  /** Tailwind text colour class. */
  tone: string;
  /** Tailwind border/background accent classes. */
  accent: string;
  blurb: string;
}

export const ROLE_INFO: Record<Role, RoleInfo> = {
  mafia: {
    label: "Mafia",
    plural: "Mafia",
    tone: "text-ember",
    accent: "border-blood/60 bg-blood/10",
    blurb: "Each night, agree with your family on one person to eliminate. By day, blend in.",
  },
  doctor: {
    label: "Doctor",
    plural: "Doctors",
    tone: "text-moss",
    accent: "border-moss/50 bg-moss/10",
    blurb: "Each night, choose one person to protect. If the mafia pick them, they survive.",
  },
  detective: {
    label: "Detective",
    plural: "Detectives",
    tone: "text-steel",
    accent: "border-steel/50 bg-steel/10",
    blurb: "Each night, investigate one person and learn whether they are Mafia.",
  },
  villager: {
    label: "Villager",
    plural: "Villagers",
    tone: "text-parchment",
    accent: "border-parchment/40 bg-parchment/5",
    blurb: "You have no night power. Read the room, argue well, and vote out the mafia.",
  },
};

export function pluralRole(role: Role, count: number): string {
  return `${count} ${count === 1 ? ROLE_INFO[role].label : ROLE_INFO[role].plural}`;
}

/**
 * Roles announced to the whole table. Private knowledge (your own role, your
 * mafia teammates) is left out on purpose: the player list is on screen all
 * game, so anyone glancing at your phone could read it.
 */
export function publicRoles(view: PlayerView): Partial<Record<PlayerId, Role>> {
  const roles: Partial<Record<PlayerId, Role>> = {};
  for (const event of view.events) {
    const id = eliminatedBy(event);
    if (id && event.revealedRole) roles[id] = event.revealedRole;
  }
  return roles;
}
