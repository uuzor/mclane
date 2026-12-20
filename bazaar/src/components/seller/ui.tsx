import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const tones = {
  brand: "border-brand/35 bg-brand/10 text-brand",
  orange: "border-orange/35 bg-orange/10 text-orange",
  teal: "border-teal/35 bg-teal/10 text-teal",
  green: "border-green/35 bg-green/10 text-green",
  pink: "border-pink/35 bg-pink/10 text-pink",
  plain: "border-line bg-surface text-fg",
} as const;

export type Tone = keyof typeof tones;

export function Stat({
  label,
  value,
  hint,
  icon: Icon,
  tone = "plain",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div className={cn("rounded-2xl border p-4", tones[tone], className)}>
      <div className="flex items-center justify-between gap-2">
        <p
          className={cn(
            "text-[11px] font-semibold uppercase tracking-wide",
            tone === "plain" ? "text-muted" : "opacity-80",
          )}
        >
          {label}
        </p>
        {Icon ? <Icon className="size-4 opacity-70" /> : null}
      </div>
      <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
      {hint ? (
        <p className={cn("mt-0.5 text-xs", tone === "plain" ? "text-muted" : "opacity-70")}>{hint}</p>
      ) : null}
    </div>
  );
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-3xl border border-line bg-surface", className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {title ? <h2 className="text-sm font-bold tracking-tight">{title}</h2> : null}
            {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
          </div>
          {action ? <div className="ml-auto shrink-0">{action}</div> : null}
        </div>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-line px-5 py-10 text-center">
      <span className="mx-auto grid size-11 place-items-center rounded-2xl border border-line bg-surface text-faint">
        <Icon className="size-5" />
      </span>
      <p className="mt-3 text-sm font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{body}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Pill({
  children,
  tone = "plain",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function ShopSelect({
  shops,
  value,
  onChange,
  allLabel,
}: {
  shops: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
  allLabel?: string;
}) {
  if (shops.length < 2) return null;
  return (
    <select
      aria-label="Shop"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-10 rounded-full border border-line bg-surface px-3.5 text-sm font-medium outline-none focus:border-brand"
    >
      {allLabel ? <option value="all">{allLabel}</option> : null}
      {shops.map((shop) => (
        <option key={shop.id} value={shop.id}>
          {shop.name}
        </option>
      ))}
    </select>
  );
}

export function PageHeading({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
