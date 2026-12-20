import { useId } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/cn";

export function Mark({ className }: { className?: string }) {
  const gradient = `bz-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7 shrink-0", className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c5cff" />
          <stop offset="0.6" stopColor="#ff4fa3" />
          <stop offset="1" stopColor="#ff8a3d" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="10" fill={`url(#${gradient})`} />
      <path d="M16 6.5c-4 0-7 3-7 6.8 0 4.9 5.6 10.4 6.5 11.2.3.3.7.3 1 0 .9-.8 6.5-6.3 6.5-11.2 0-3.8-3-6.8-7-6.8Zm0 9.4a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4Z" fill="#101114" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn("inline-flex items-center gap-2 text-fg", className)}>
      <Mark />
      <span className="text-[17px] font-bold tracking-tight">Bazaar</span>
    </Link>
  );
}
