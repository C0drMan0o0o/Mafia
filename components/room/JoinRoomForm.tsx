"use client";

import { useLayoutEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MAX_NAME_LENGTH } from "@/lib/game/constants";
import { api, ApiError } from "@/lib/client/api";
import { readSavedName, saveName, saveSeat, subscribeToSession } from "@/lib/client/session";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

type Mode = "join" | "create";

type Props = { mode?: Mode; initialCode?: string };

const inputClass =
  "min-h-13 w-full rounded-xl border border-bone/15 bg-ink/70 px-4 text-lg text-bone placeholder:text-ash/70 transition-colors focus:border-brass focus:outline-none";

/** Create a room, or join one with a code. Saves the seat so reloads restore it. */
export function JoinRoomForm({ mode = "join", initialCode = "" }: Props) {
  const router = useRouter();
  const savedName = useSyncExternalStore(subscribeToSession, readSavedName, () => "");
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? savedName;
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isCreate = mode === "create";

  // Next.js keeps this page alive (hidden) after we navigate to the room, so a
  // successful submit would leave the button spinning when the player comes
  // back. Clear the transient submit state whenever the page is hidden.
  useLayoutEffect(() => {
    return () => {
      setIsSubmitting(false);
      setError(null);
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const seat = isCreate ? await api.createRoom(name) : await api.joinRoom(code, name);
      saveName(name.trim());
      saveSeat(seat.code, { playerId: seat.playerId, token: seat.token });
      router.push(`/room/${seat.code}`);
    } catch (e: unknown) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {!isCreate && (
        <label className="block">
          <span className="mb-1 block text-[0.7rem] font-semibold uppercase tracking-[0.25em] text-ash">Room code</span>
          <input
            className={`${inputClass} font-display text-2xl uppercase tracking-[0.4em]`}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
            placeholder="ABCD"
            autoCapitalize="characters"
            autoComplete="off"
            inputMode="text"
            required
            minLength={4}
            maxLength={4}
            pattern="[A-Z]{4}"
            title="Room codes are 4 letters."
          />
        </label>
      )}
      <label className="block">
        <span className="mb-1 block text-[0.7rem] font-semibold uppercase tracking-[0.25em] text-ash">Your nickname</span>
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Don Vito"
          autoComplete="nickname"
          required
          maxLength={MAX_NAME_LENGTH}
        />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" block variant={isCreate ? "primary" : "secondary"} isLoading={isSubmitting}>
        {isCreate ? "Create a room" : "Take a seat"}
      </Button>
    </form>
  );
}
