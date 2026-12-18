"use client";

import { useId, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import type { Rights } from "@/lib/types";
import { Modal } from "./Dialogs";
import { useToast } from "./Shell";
import { Badge, Button, Card, ErrorBox, Field, Input, Select } from "./ui";

const TONE = { confirmed: "green", pending: "amber", expired: "red" } as const;
const LABEL = { confirmed: "Permission confirmed", pending: "Permission not confirmed", expired: "Permission expired" } as const;

/** Why the form cannot be sent yet, or "". Confirming needs a basis and who confirmed it; the link must be http(s). */
export function rightsProblem(f: { status: string; basis: string; by: string; evidence: string }): string {
  if (f.status === "confirmed" && (!f.basis.trim() || !f.by.trim())) return "To confirm, say what the permission is based on and who confirmed it.";
  if (f.evidence.trim() && !/^https?:\/\/\S+$/i.test(f.evidence.trim())) return "The evidence link must start with http:// or https://.";
  return "";
}

function RightsForm({ path, rights, canInherit, onDone, onClose }: { path: string; rights?: Rights; canInherit: boolean; onDone: () => void; onClose: () => void }) {
  const toast = useToast();
  const [status, setStatus] = useState(rights?.permissionStatus === "confirmed" || rights?.permissionStatus === "expired" ? "confirmed" : "pending");
  const [basis, setBasis] = useState(rights?.rightsBasis ?? "");
  const [by, setBy] = useState(rights?.confirmedBy ?? "");
  const [evidence, setEvidence] = useState(rights?.evidenceUrl ?? "");
  const [expires, setExpires] = useState(rights?.expiresAt ? rights.expiresAt.slice(0, 10) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ids = [useId(), useId(), useId(), useId(), useId()];
  const problem = rightsProblem({ status, basis, by, evidence });

  async function send(body: object, message: string) {
    setBusy(true);
    setError("");
    try {
      await api(path, { method: "PATCH", body });
      toast(message);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save.");
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (problem || busy) return;
    void send(
      {
        permissionStatus: status,
        rightsBasis: basis.trim(),
        confirmedBy: by.trim(),
        ...(evidence.trim() ? { evidenceUrl: evidence.trim() } : {}),
        ...(expires ? { expiresAt: new Date(`${expires}T23:59:59`).toISOString() } : { clearExpiry: true }),
      },
      "Rights saved",
    );
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Permission" htmlFor={ids[0]} hint="A confirmed permission stops counting once its expiry date passes.">
        <Select id={ids[0]} className="w-full" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Not confirmed yet</option>
          <option value="confirmed">Confirmed</option>
        </Select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Based on" htmlFor={ids[1]} hint="For example: signed licence, label agreement.">
          <Input id={ids[1]} value={basis} onChange={(e) => setBasis(e.target.value)} />
        </Field>
        <Field label="Confirmed by" htmlFor={ids[2]} hint="Who checked it.">
          <Input id={ids[2]} value={by} onChange={(e) => setBy(e.target.value)} />
        </Field>
        <Field label="Evidence link (optional)" htmlFor={ids[3]} hint="A web address of the licence or message.">
          <Input id={ids[3]} type="url" value={evidence} placeholder="https://" onChange={(e) => setEvidence(e.target.value)} />
        </Field>
        <Field label="Expires on (optional)" htmlFor={ids[4]} hint="Empty: never expires.">
          <Input id={ids[4]} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
        </Field>
      </div>
      {problem && (
        <p role="alert" className="text-xs text-danger-ink">
          {problem}
        </p>
      )}
      {error && <ErrorBox error={error} />}
      <div className="flex flex-wrap justify-between gap-2">
        {canInherit && rights?.source === "release" ? (
          <Button disabled={busy} onClick={() => void send({ inherit: true }, "The release now follows its artist")}>
            Follow the artist&rsquo;s permission
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!!problem || busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Whether the team has the right to publish the music, and the evidence for it. Release level: it can follow the artist. */
export function RightsCard({ releaseId, rights, onChanged }: { releaseId: string; rights?: Rights; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  if (!rights) return null; // an older server sends none
  const status = rights.permissionStatus;
  return (
    <Card
      title="Rights"
      actions={
        <Button small onClick={() => setEditing(true)}>
          Edit
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={TONE[status] ?? "gray"}>{LABEL[status] ?? status}</Badge>
        {rights.source === "artist" && <span className="text-xs text-muted">Follows the artist&rsquo;s permission</span>}
      </div>
      <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted">Based on</dt>
        <dd>{rights.rightsBasis || "–"}</dd>
        <dt className="text-muted">Confirmed by</dt>
        <dd>
          {rights.confirmedBy || "–"}
          {rights.confirmedAt ? <span className="text-muted"> · {fmtDate(rights.confirmedAt)}</span> : null}
        </dd>
        <dt className="text-muted">Evidence</dt>
        <dd className="min-w-0 break-words">
          {rights.evidenceUrl && /^https?:\/\//i.test(rights.evidenceUrl) ? (
            <a href={rights.evidenceUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
              {rights.evidenceUrl}
            </a>
          ) : (
            "–"
          )}
        </dd>
        <dt className="text-muted">Expires</dt>
        <dd>{rights.expiresAt ? fmtDate(rights.expiresAt) : "Never"}</dd>
      </dl>
      <Modal open={editing} title="Edit rights" onClose={() => setEditing(false)} wide>
        {editing && <RightsForm path={`/releases/${releaseId}/rights`} rights={rights} canInherit onDone={onChanged} onClose={() => setEditing(false)} />}
      </Modal>
    </Card>
  );
}
