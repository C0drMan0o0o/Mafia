import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-6 text-center">
      <div aria-hidden className="atmosphere" />
      <div>
        <p className="font-display text-6xl italic text-ember">404</p>
        <p className="mt-3 text-parchment">Nothing here but an empty chair.</p>
        <Link href="/" className="mt-6 inline-block text-brass underline underline-offset-4">
          Back to the start
        </Link>
      </div>
    </main>
  );
}
