"use client";

import { useId, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Dialogs";
import { ICheck, ICopy, IKey, IPlus, IShieldAlert } from "@/components/icons";
import { useToast } from "@/components/Shell";
import { Badge, Button, Empty, ErrorBox, Field, Input, Loading, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { DEFAULT_SCOPES, KEY_SCOPES, keyEditError, keyState, scopeChange, scopeLabel, scopeProblem, type ApiKey, type ApiKeyList, type CreatedApiKey } from "@/lib/imports";
import { useApi } from "@/lib/useApi";

const EXPIRY = [
  { days: 1, label: "1 day" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
];

const IMPORT_WARNING =
  "Whoever has this key can import songs until it expires or you revoke it: it can create artists and releases, and can publish them to listeners straight away. It opens nothing else (no accounts, no other admin pages).";
const WIDER_WARNING =
  "Whoever has this key can do everything ticked below as you, until it expires or you revoke it, and every change is recorded under its name. Whatever you leave unticked stays closed. A key never opens accounts, bans, reviews, notifications, other keys, enquiries or sweepers.";

/** The tick boxes for what a key may do. The same list when a key is made and when its scopes are edited. */
function ScopePicker({ scopes, onChange, problem }: { scopes: string[]; onChange: (s: string[]) => void; problem: string }) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-xs font-medium text-ink">What the key may do</legend>
      <ul className="divide-y divide-line rounded-control border border-line">
        {KEY_SCOPES.map((s) => (
          <li key={s.value}>
            <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2 text-sm hover:bg-sunken/50">
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={scopes.includes(s.value)} onChange={(e) => onChange(e.target.checked ? [...scopes, s.value] : scopes.filter((v) => v !== s.value))} />
              <span>
                <span className="font-medium">{s.label}</span>
                {s.risky && <span className="ml-2 text-[11px] font-medium text-warning-ink">Changes things</span>}
                <span className="block text-xs text-muted">{s.what}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="text-xs text-danger-ink">
          {problem}
        </p>
      )}
    </fieldset>
  );
}

/** Change what an existing key may do. Its secret, name and expiry stay the same. */
function EditScopes({ k, onDone, onClose }: { k: ApiKey; onDone: () => void; onClose: () => void }) {
  const toast = useToast();
  const start = k.scopes?.length ? k.scopes : DEFAULT_SCOPES;
  const [scopes, setScopes] = useState<string[]>(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const problem = scopeProblem(scopes);
  const { added, removed } = scopeChange(start, scopes);
  const changed = added.length + removed.length > 0;
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || problem || !changed) return;
        setBusy(true);
        setError("");
        try {
          await api(`/api-keys/${k.id}`, { method: "PATCH", body: { scopes } });
          toast(`Scopes of “${k.name}” updated`);
          onDone();
          onClose();
        } catch (err) {
          setError(err instanceof ApiError ? keyEditError(err.code, err.message) : "Could not save.");
          setBusy(false);
        }
      }}
    >
      <p className="rounded-control border border-line bg-sunken/40 p-3 text-sm">
        The key&rsquo;s secret, name and expiry do not change, so nobody needs a new key. <strong>The new scopes apply from the key&rsquo;s very next request.</strong> The change is recorded in the audit log.
      </p>
      <ScopePicker scopes={scopes} onChange={setScopes} problem={problem} />
      {changed && (
        <div role="status" className="space-y-0.5 text-sm">
          {added.length > 0 && <p className="text-success-ink">Adds: {added.map(scopeLabel).join(", ")}</p>}
          {removed.length > 0 && <p className="text-danger-ink">Removes: {removed.map(scopeLabel).join(", ")}</p>}
        </div>
      )}
      {error && <ErrorBox error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy || !!problem || !changed}>
          {busy ? "Saving…" : "Save scopes"}
        </Button>
      </div>
    </form>
  );
}

function CreateForm({ onCreated, onClose }: { onCreated: (k: CreatedApiKey) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [days, setDays] = useState(7);
  const [scopes, setScopes] = useState<string[]>(DEFAULT_SCOPES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const a = useId();
  const b = useId();
  const problem = scopeProblem(scopes);
  const importOnly = scopes.length === 1 && scopes[0] === "import";
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim() || busy || problem) return;
        setBusy(true);
        setError("");
        try {
          // an import-only key is what an older server makes anyway, so it is not sent
          onCreated(await api<CreatedApiKey>("/api-keys", { method: "POST", body: { name: name.trim(), expiresInDays: days, ...(importOnly ? {} : { scopes }) } }));
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Could not create the key.");
          setBusy(false);
        }
      }}
    >
      <div className="flex gap-2.5 rounded-control border border-warning/40 bg-warning/10 p-3 text-sm text-warning-ink">
        <IShieldAlert size={18} className="mt-0.5 shrink-0" />
        <p>{importOnly ? IMPORT_WARNING : WIDER_WARNING}</p>
      </div>
      <Field label="Name" htmlFor={a} hint="What or who will use it, so you can recognise and revoke it later (1–60 characters)">
        <Input id={a} value={name} maxLength={60} autoFocus placeholder="LuoTunes loader" onChange={(e) => setName(e.target.value)} />
      </Field>
      <ScopePicker scopes={scopes} onChange={setScopes} problem={problem} />
      <Field label="Expires after" htmlFor={b} hint="Choose the shortest time the job needs. A running import finishes even if its key expires.">
        <Select id={b} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {EXPIRY.map((x) => (
            <option key={x.days} value={x.days}>
              {x.label}
            </option>
          ))}
        </Select>
      </Field>
      {error && <ErrorBox error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!name.trim() || busy || !!problem}>
          {busy ? "Creating…" : "Create key"}
        </Button>
      </div>
    </form>
  );
}

/** The only time the whole key is visible. It lives in this component's state and nowhere else. */
function Reveal({ created, onDone }: { created: CreatedApiKey; onDone: () => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const id = useId();
  async function copy() {
    try {
      await navigator.clipboard.writeText(created.key);
      setCopied(true);
      toast("Key copied");
    } catch {
      input.current?.select();
      toast("Select the key and copy it by hand.", "error");
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-sm">
        Copy the key for <strong>{created.name}</strong> now. <strong>You will not be able to see it again</strong>: the server keeps only a fingerprint of it. It expires {fmtDateTime(created.expiresAt)}.
      </p>
      <Field label="API key" htmlFor={id} hint="Send it as  Authorization: Bearer <key>. Give it to the script, never your password, and do not put it in chat, email or code.">
        <div className="flex gap-2">
          <Input id={id} ref={input} readOnly value={created.key} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" />
          <Button variant="primary" onClick={copy}>
            {copied ? <ICheck size={14} /> : <ICopy size={14} />} {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 accent-primary" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        I have saved the key somewhere safe.
      </label>
      <div className="flex justify-end">
        <Button variant="primary" disabled={!saved} onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

function StateBadge({ k }: { k: ApiKey }) {
  const s = keyState(k);
  return s === "active" ? <Badge tone="green">Active</Badge> : s === "expired" ? <Badge>Expired</Badge> : <Badge tone="red">Revoked</Badge>;
}

export default function ApiKeysPage() {
  const q = useApi<ApiKeyList>("/api-keys");
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const [editing, setEditing] = useState<ApiKey | null>(null);
  const keys = q.data?.keys ?? [];
  const active = keys.filter((k) => keyState(k) === "active").length;

  return (
    <>
      <PageHeader
        title="API keys"
        subtitle="Keys let a script or an automated manager work without your password. Each key is limited to the things you tick when you make it."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <IPlus size={14} /> New key
          </Button>
        }
      />
      {q.error && <ErrorBox error={q.error} onRetry={q.reload} />}
      {!q.data && !q.error && <Loading />}
      {q.data && keys.length === 0 && <Empty icon={<IKey size={20} />}>No keys yet. Create one when a script needs to import a catalogue or a manager needs to work on it.</Empty>}
      {keys.length > 0 && (
        <>
          <p className="mb-2 text-xs text-muted">
            {active} active key{active === 1 ? "" : "s"}. Revoke any key you do not recognise or no longer need.
          </p>
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Can do</Th>
                <Th>State</Th>
                <Th>Last used</Th>
                <Th>Expires</Th>
                <Th>Created by</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => {
                const s = keyState(k);
                return (
                  <tr key={k.id} className={s === "active" ? "hover:bg-sunken/50" : "text-muted"}>
                    <Td>
                      <div className="font-medium">{k.name}</div>
                      <code className="text-[11px] text-muted">{k.prefix}…</code>
                    </Td>
                    <Td>
                      <div className="flex max-w-64 flex-wrap gap-1">
                        {(k.scopes?.length ? k.scopes : DEFAULT_SCOPES).map((sc) => (
                          <Badge key={sc} tone={sc === "destructive" ? "red" : "gray"}>
                            {scopeLabel(sc)}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td>
                      <StateBadge k={k} />
                      {k.revokedAt && <div className="mt-0.5 text-[11px] text-muted">{fmtDateTime(k.revokedAt)}</div>}
                    </Td>
                    <Td>{k.lastUsedAt ? fmtDateTime(k.lastUsedAt) : <span className="text-muted">Never</span>}</Td>
                    <Td>{fmtDate(k.expiresAt)}</Td>
                    <Td>
                      <div className="max-w-28 break-all">{k.createdBy}</div>
                      <div className="text-[11px] text-muted">{fmtDate(k.createdAt)}</div>
                    </Td>
                    <Td className="text-right">
                      {!k.revokedAt && (
                        <div className="flex flex-col items-end gap-0.5 whitespace-nowrap">
                          {s === "active" && (
                            <Button small variant="ghost" aria-label={`Edit scopes of ${k.name}`} onClick={() => setEditing(k)}>
                              Edit scopes
                            </Button>
                          )}
                          <Button small variant="ghost" aria-label={`Revoke ${k.name}`} onClick={() => setRevoking(k)}>
                            Revoke
                          </Button>
                        </div>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </>
      )}

      <Modal open={creating} title="New API key" onClose={() => setCreating(false)} wide>
        {creating && (
          <CreateForm
            onClose={() => setCreating(false)}
            onCreated={(k) => {
              setCreating(false);
              setCreated(k);
              q.reload();
            }}
          />
        )}
      </Modal>
      <Modal open={!!editing} title={`Scopes of “${editing?.name ?? ""}”`} onClose={() => setEditing(null)} wide>
        {editing && <EditScopes key={editing.id} k={editing} onDone={q.reload} onClose={() => setEditing(null)} />}
      </Modal>
      <Modal open={!!created} title="Your new key" onClose={() => setCreated(null)} wide dismissable={false}>
        {created && <Reveal created={created} onDone={() => setCreated(null)} />}
      </Modal>
      <ConfirmDialog
        open={!!revoking}
        title={`Revoke "${revoking?.name ?? ""}"?`}
        description="It stops working at once. Any script still using it will be refused. An import that is already running finishes. This cannot be undone: make a new key if you need one."
        confirmLabel="Revoke key"
        onClose={() => setRevoking(null)}
        onConfirm={async () => {
          if (!revoking) return;
          await api(`/api-keys/${revoking.id}`, { method: "DELETE" });
          toast("Key revoked");
          q.reload();
        }}
      />
    </>
  );
}
