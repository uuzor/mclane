import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Mark } from "@/components/brand";
import { GROK_PROVIDERS, authClient, authEnabled, signIn } from "@/lib/auth/client";
import { emailAndPasswordEnabled } from "@/lib/auth/email-password";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  component: Login,
});

const field =
  "h-12 w-full rounded-full border border-line bg-surface px-4 text-sm outline-none placeholder:text-faint focus:border-brand";

function EmailPasswordForm() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const target = redirect?.startsWith("/") ? redirect : "/";
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const result =
        mode === "signup"
          ? await authClient.signUp.email({ email, password, name: name || email.split("@")[0] })
          : await authClient.signIn.email({ email, password });
      if (result.error) throw new Error(result.error.message ?? "Could not sign in");
      toast.success(mode === "signup" ? "Account created" : "Signed in");
      await navigate({ to: target });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-2">
      {mode === "signup" ? (
        <input
          className={field}
          placeholder="Shop name or your name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
        />
      ) : null}
      <input
        className={field}
        type="email"
        required
        placeholder="you@example.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        autoComplete="email"
      />
      <input
        className={field}
        type="password"
        required
        minLength={8}
        placeholder="Password (8+ characters)"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        autoComplete={mode === "signup" ? "new-password" : "current-password"}
      />
      <button
        type="submit"
        disabled={busy}
        className="h-12 w-full rounded-full bg-fg text-sm font-semibold text-bg disabled:opacity-60"
      >
        {busy ? "Working…" : mode === "signup" ? "Create account" : "Sign in"}
      </button>
      <button
        type="button"
        onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
        className="w-full py-1 text-xs font-medium text-muted underline-offset-4 hover:text-fg hover:underline"
      >
        {mode === "signup" ? "I already have an account" : "New here? Create an account"}
      </button>
    </form>
  );
}

function Login() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-5 py-10 text-fg">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3">
          <Mark className="size-11 rounded-full" />
          <div>
            <p className="text-lg font-bold leading-tight">Bazaar</p>
            <p className="text-xs text-muted">Local shops, deals and suppliers</p>
          </div>
        </div>

        <h1 className="mt-9 text-2xl font-bold tracking-tight">Sign in to sell</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Keep your shops, deals, saves and bookings with your account instead of this browser.
        </p>

        {authEnabled && emailAndPasswordEnabled ? <EmailPasswordForm /> : null}

        <div className="mt-6 space-y-2">
          {authEnabled && emailAndPasswordEnabled ? (
            <p className="pb-1 text-center text-[11px] font-medium uppercase tracking-wider text-faint">
              or continue with
            </p>
          ) : null}
          {authEnabled ? (
            GROK_PROVIDERS.map((provider) => (
              <button
                key={provider.providerId}
                type="button"
                onClick={() => void signIn(provider.providerId, { callbackURL: "/" })}
                className="flex h-12 w-full cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-sm font-semibold transition-colors hover:border-line-strong hover:bg-surface-2"
              >
                Continue with {provider.label}
              </button>
            ))
          ) : (
            <p className="rounded-2xl border border-line px-4 py-6 text-center text-sm text-muted">
              Sign-in is turned off in this build.
            </p>
          )}
        </div>

        <Link
          to="/"
          className="mt-6 inline-block text-sm font-medium text-muted underline-offset-4 hover:text-fg hover:underline"
        >
          Keep browsing without an account
        </Link>
      </div>
    </main>
  );
}
