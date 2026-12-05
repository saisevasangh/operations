"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Modal } from "./Modal";
import { useToast } from "./Toast";
import { Spinner } from "./Spinner";
import type { Result } from "@/lib/action";

export type Opt = { value: string; label: string };
export type FieldDef = {
  name: string; label: string;
  type?: "text" | "number" | "date" | "time" | "tel" | "select" | "checkbox" | "file" | "textarea" | "email";
  options?: Opt[]; required?: boolean; step?: string; min?: number; max?: number; wide?: boolean;
  def?: string | number | boolean | null; accept?: string; capture?: "user" | "environment"; createOnly?: boolean; virtual?: boolean;
  placeholder?: string; maxLength?: number;
};

/** Shrink phone photos in the browser (max 800px JPEG) so uploads are fast on mobile data. */
async function downscale(file: File, max = 800): Promise<File> {
  if (!file.type.startsWith("image/") || file.size === 0) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.75));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

export function FieldInput({ f, value }: { f: FieldDef; value?: unknown }) {
  const v = value ?? f.def ?? "";
  const common = { name: f.name, id: "f_" + f.name, required: f.required };
  if (f.type === "select")
    return (
      <select {...common} defaultValue={String(v)}>
        {!f.required && <option value="">—</option>}
        {(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  if (f.type === "textarea") return <textarea {...common} defaultValue={String(v)} rows={3} maxLength={f.maxLength ?? 500} placeholder={f.placeholder} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px", fontSize: 13.5, font: "inherit" }} />;
  if (f.type === "checkbox") return <input {...common} type="checkbox" defaultChecked={!!v && v !== "false"} style={{ width: 20, height: 20, accentColor: "var(--brand)" }} />;
  if (f.type === "file") return <input {...common} type="file" accept={f.accept ?? "image/*"} capture={f.capture} />;
  return (
    <input {...common} type={f.type ?? "text"} defaultValue={String(v)} step={f.step ?? (f.type === "number" ? "any" : undefined)}
      min={f.min} max={f.max} inputMode={f.type === "number" ? "decimal" : f.type === "tel" ? "tel" : undefined}
      maxLength={f.maxLength ?? (f.type === "text" || f.type === "tel" ? 200 : undefined)} placeholder={f.placeholder} autoComplete="off" />
  );
}

export function FormModal({ title, sub, fields, initial, submitLabel = "Save", action, onClose, children }: {
  title: string; sub?: string; fields: FieldDef[]; initial?: Record<string, unknown>; submitLabel?: string;
  action: (fd: FormData) => Promise<Result<unknown>>; onClose: () => void; children?: ReactNode;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  return (
    <Modal title={title} sub={sub} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          fields.filter((f) => f.type === "checkbox").forEach((f) => { if (!data.has(f.name)) data.set(f.name, "false"); });
          setErr("");
          start(async () => {
            for (const f of fields.filter((x) => x.type === "file")) {
              const file = data.get(f.name);
              if (file instanceof File && file.size > 0) data.set(f.name, await downscale(file));
            }
            const r = await action(data);
            if (r.ok) { toast(r.msg ?? "Saved"); onClose(); } else setErr(r.error);
          });
        }}
      >
        <fieldset className="fs" disabled={pending}>
        <div className="fg">
          {fields.map((f) => (
            <label key={f.name} className={"f" + (f.wide || f.type === "textarea" ? " w" : "")}>
              {f.label}{f.required ? " *" : ""}
              <FieldInput f={f} value={initial?.[f.name]} />
            </label>
          ))}
        </div>
        </fieldset>
        {children}
        {err && <p role="alert" style={{ color: "var(--bad)", fontWeight: 600, margin: "0 0 10px" }}>{err}</p>}
        <div className="mf">
          <button type="button" className="btn" disabled={pending} onClick={onClose}>Cancel</button>
          <button className="btn p" disabled={pending} aria-busy={pending}>{pending ? <><Spinner />Saving…</> : submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

/** A button that opens a FormModal. Server actions are passed straight through as `action`. */
export function FormButton({ label, small, primary, ...rest }: Omit<React.ComponentProps<typeof FormModal>, "onClose"> & { label: string; small?: boolean; primary?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={"btn" + (small ? " s" : "") + (primary ? " p" : "")} onClick={() => setOpen(true)}>{label}</button>
      {open && <FormModal {...rest} onClose={() => setOpen(false)} />}
    </>
  );
}
