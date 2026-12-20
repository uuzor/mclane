import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LogIn, Store } from "lucide-react";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { cn } from "@/lib/cn";

/** Account slot: a reserved skeleton while the session resolves, then user or sign-in. */
export function AccountChip({ className }: { className?: string }) {
  const { user, isPending } = useCurrentUserState();
  // The session only exists on the client: hold the skeleton through the first
  // client render so hydration matches the server, then show the real chip.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted || isPending) {
    return (
      <span
        aria-hidden
        className={cn("glass block h-11 w-11 animate-pulse rounded-full", className)}
      />
    );
  }

  if (!user) {
    return (
      <Link
        to="/login"
        aria-label="Sign in"
        className={cn(
          "glass inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium",
          className,
        )}
      >
        <LogIn className="size-[18px]" />
        <span className="hidden sm:inline">Sign in</span>
      </Link>
    );
  }

  return (
    <div
      className={cn(
        "glass flex h-11 shrink-0 items-center gap-1 rounded-full pl-1 pr-2",
        className,
      )}
    >
      <Link
        to="/seller"
        aria-label="Seller dashboard"
        title="Seller dashboard"
        className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:text-fg"
      >
        <Store className="size-[18px]" />
      </Link>
      <UserButton />
    </div>
  );
}
