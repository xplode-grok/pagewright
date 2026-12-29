import { useEffect, useState, type ReactNode } from "react";
import { bridgeCall, whenBridgeReady } from "./bridge";

export { useEffect, useMemo, useState } from "react";

export function Page({ children }: { children?: ReactNode }) {
  return <article className="pw-page">{children}</article>;
}

export function PageHeader({
  kicker,
  title,
  summary,
  meta,
  deck,
  byline,
}: {
  kicker?: string;
  title: string;
  summary?: string;
  meta?: string;
  deck?: string;
  byline?: string;
}) {
  const lead = summary ?? deck;
  const foot = meta ?? byline;
  return (
    <header className="pw-header">
      {kicker ? <p className="pw-kicker">{kicker}</p> : null}
      <h1 className="pw-title">{title}</h1>
      {lead ? <p className="pw-summary">{lead}</p> : null}
      {foot ? <p className="pw-meta">{foot}</p> : null}
    </header>
  );
}

/** Compatibility alias. Prefer PageHeader. */
export const Masthead = PageHeader;

export function Headline({ children }: { children?: ReactNode }) {
  return <h2 className="pw-title pw-title--sub">{children}</h2>;
}

export function Section({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="pw-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function Body({ children }: { children?: ReactNode }) {
  return <p className="pw-body">{children}</p>;
}

export function Columns({ children }: { children?: ReactNode }) {
  return <div className="pw-columns">{children}</div>;
}

export function Grid({ children }: { children?: ReactNode }) {
  return <div className="pw-grid">{children}</div>;
}

export function Stack({ children }: { children?: ReactNode }) {
  return <div className="pw-stack">{children}</div>;
}

export function Row({ children }: { children?: ReactNode }) {
  return <div className="pw-row">{children}</div>;
}

export function Rule() {
  return <hr className="pw-rule" />;
}

export function Card({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <article className="pw-card">
      {title ? <h3 className="pw-card-title">{title}</h3> : null}
      {children}
    </article>
  );
}

export function Callout({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warn" | "bad";
  title?: string;
  children?: ReactNode;
}) {
  return (
    <aside className="pw-callout" data-tone={tone} role="note">
      {title ? <strong>{title}</strong> : null}
      <div>{children}</div>
    </aside>
  );
}

export function Button({
  children,
  onClick,
  variant = "default",
  disabled,
}: {
  children?: ReactNode;
  onClick?: () => void;
  variant?: "default" | "primary";
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={variant === "primary" ? "pw-btn pw-btn--primary" : "pw-btn"}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="pw-field">
      <span>{label}</span>
      <input
        className="pw-input"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label className="pw-field">
      <span>{label}</span>
      <input
        className="pw-input"
        type="number"
        inputMode="decimal"
        value={Number.isFinite(value) ? value : 0}
        min={min}
        max={max}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="pw-field">
      <span>{label}</span>
      <select className="pw-select" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="pw-check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Checklist({
  items,
  values,
  onChange,
}: {
  items: Array<{ id: string; label: string }>;
  values: Record<string, boolean>;
  onChange: (id: string, checked: boolean) => void;
}) {
  return (
    <div className="pw-stack">
      {items.map((item) => (
        <Checkbox
          key={item.id}
          label={item.label}
          checked={Boolean(values[item.id])}
          onChange={(checked) => onChange(item.id, checked)}
        />
      ))}
    </div>
  );
}

export function Table({
  columns,
  rows,
}: {
  columns: string[];
  rows: Array<Array<ReactNode>>;
}) {
  return (
    <div className="pw-tablewrap">
      <table className="pw-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="pw-stat">
      <span>{label}</span>
      <b>{value}</b>
      {hint ? <p className="pw-meta">{hint}</p> : null}
    </div>
  );
}

export function Chart({
  label,
  items,
}: {
  label: string;
  items: Array<{ label: string; value: number; max?: number }>;
}) {
  const peak = Math.max(1, ...items.map((item) => item.max ?? item.value));
  return (
    <div className="pw-chart" role="img" aria-label={label}>
      <p className="pw-chart-label">{label}</p>
      {items.map((item) => {
        const width = Math.max(0, Math.min(100, (item.value / (item.max ?? peak)) * 100));
        return (
          <div className="pw-chart-row" key={item.label}>
            <span>{item.label}</span>
            <div className="pw-chart-track">
              <div className="pw-chart-bar" style={{ width: `${width}%` }} />
            </div>
            <span className="pw-chart-value">{item.value}</span>
          </div>
        );
      })}
    </div>
  );
}

export function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="pw-list">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function Code({ children }: { children: string }) {
  return <pre className="pw-code">{children}</pre>;
}

export function Badge({ children }: { children?: ReactNode }) {
  return <span className="pw-badge">{children}</span>;
}

export function ExternalLink({ href, children }: { href: string; children?: ReactNode }) {
  return (
    <Button
      onClick={() => {
        void openExternal(href);
      }}
    >
      {children}
    </Button>
  );
}

export async function openExternal(url: string): Promise<void> {
  await whenBridgeReady();
  await bridgeCall("nav.external", { url });
}

export function usePageStore<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await whenBridgeReady();
        const stored = await bridgeCall("kv.get", { key });
        if (!cancelled && stored !== null && stored !== undefined) setValue(stored as T);
      } catch {
        /* Preview frames may deny storage; keep the initial value. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  const save = (next: T) => {
    setValue(next);
    void (async () => {
      try {
        await whenBridgeReady();
        await bridgeCall("kv.set", { key, value: next });
      } catch {
        /* Host rejected the write. */
      }
    })();
  };

  return [value, save];
}
