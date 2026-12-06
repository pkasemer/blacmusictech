import { cx } from "./ui";

/** The blue seal with a white tick that marks a verified artist: the same mark the app shows. */
export function VerifiedBadge({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Verified artist" className={cx("inline-block shrink-0 align-[-0.15em]", className)}>
      <title>Verified artist</title>
      <path fill="#0095F6" d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
      <path d="m8.6 12.3 2.5 2.5 4.6-4.9" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
