"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Modal } from "@/components/Dialogs";
import { Chips } from "@/components/import-parts";
import { useToast } from "@/components/Shell";
import { Badge, Button, Empty, ErrorBox, Field, Loading, PageHeader, Select, Table, Td, Textarea, Th } from "@/components/ui";
import { api, ApiError, qs } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { ACTIONS, effectLine, noteProblem, NOTE_MAX, REASON_LABEL, reportError, TARGET_LABEL, targetHref, type Report, type ReportAction, type ReportList, type ReportStatus, type ResolveAnswer } from "@/lib/reports";
import { useApi, usePoll } from "@/lib/useApi";

const LIMIT = 25;

function Target({ r }: { r: Report }) {
  const href = targetHref(r);
  return (
    <>
      {href ? (
        <Link href={href} className="font-medium hover:underline">
          {r.targetLabel || r.targetId}
        </Link>
      ) : (
        <span className="font-medium">{r.targetLabel || r.targetId}</span>
      )}
      <div className="text-xs text-muted">{TARGET_LABEL[r.targetType] ?? r.targetType}</div>
    </>
  );
}

function Resolve({ report, onClose, onDone }: { report: Report; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [action, setAction] = useState<ReportAction>("dismiss");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<ResolveAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const a = useId();
  const b = useId();
  const problem = noteProblem(note);
  const chosen = ACTIONS.find((x) => x.value === action)!;

  async function send(dryRun: boolean) {
    setBusy(true);
    setError("");
    try {
      const answer = await api<ResolveAnswer>(`/reports/${report.id}/resolve`, { method: "POST", body: { action, note: note.trim(), ...(dryRun ? { dryRun: true } : {}) } });
      if (dryRun) setPreview(answer);
      else {
        toast("Report resolved");
        onDone();
        onClose();
      }
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      setError(err ? reportError(err.code, err.message) : "Could not save.");
      if (err?.code === "not_open") onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-control border border-line bg-sunken/40 p-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Target r={report} />
          <Badge tone="amber">{REASON_LABEL[report.reason] ?? report.reason}</Badge>
          <span className="text-xs text-muted">
            {report.reporters} reporter{report.reporters === 1 ? "" : "s"} · {fmtDateTime(report.createdAt)}
          </span>
        </div>
        {report.details && <p className="mt-2 whitespace-pre-wrap break-words">{report.details}</p>}
      </div>
      {!preview ? (
        <>
          <Field label="What to do" htmlFor={a} hint={chosen.what}>
            <Select id={a} className="w-full" value={action} onChange={(e) => setAction(e.target.value as ReportAction)}>
              {ACTIONS.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note (kept in the audit log)" htmlFor={b} hint={problem || `${note.trim().length} of ${NOTE_MAX}`}>
            <Textarea id={b} rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </>
      ) : (
        <div role="status" className="rounded-control border border-primary/30 bg-primary-soft p-3 text-sm">
          <p className="font-medium">{chosen.label}</p>
          <p>{effectLine(preview.effects)}</p>
          {!!preview.effects.releases?.length && <p className="mt-1 break-all text-xs text-muted">{preview.effects.releases.join(", ")}</p>}
          <p className="mt-1 text-xs text-muted">Nothing has been applied yet.</p>
        </div>
      )}
      {error && <ErrorBox error={error} />}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        {preview ? (
          <>
            <Button disabled={busy} onClick={() => setPreview(null)}>
              Back
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void send(false)}>
              {busy ? "Applying…" : "Apply"}
            </Button>
          </>
        ) : (
          <Button variant="primary" disabled={!!problem || busy} onClick={() => void send(true)}>
            {busy ? "Checking…" : "Preview"}
          </Button>
        )}
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const [status, setStatus] = useState<ReportStatus>("open");
  const [targetType, setTargetType] = useState("");
  const [stack, setStack] = useState<string[]>([]);
  const [resolving, setResolving] = useState<Report | null>(null);
  const cursor = stack[stack.length - 1] ?? "";
  const q = useApi<ReportList>(`/reports${qs({ status, targetType, limit: LIMIT, cursor })}`);
  usePoll(status === "open", q.reload, 30_000);
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setStack([]);
  };

  return (
    <>
      <PageHeader title="Reports" subtitle="Listeners flag releases, songs, artists and accounts. Review each one, then dismiss it or act on it. Every decision is recorded with your note." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Chips
          label="Status"
          value={status}
          onChange={reset(setStatus)}
          options={[
            { value: "open", label: "Open", count: q.data ? q.data.open : "…" },
            { value: "resolved", label: "Resolved", count: "" },
          ]}
        />
        <Select aria-label="What was reported" value={targetType} onChange={(e) => reset(setTargetType)(e.target.value)}>
          <option value="">Everything</option>
          {Object.entries(TARGET_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}s
            </option>
          ))}
        </Select>
      </div>
      {q.error ? (
        q.error.code === "not_available" || q.error.status === 404 ? (
          <Empty>The server has no reports yet. It needs the latest Backend update.</Empty>
        ) : (
          <ErrorBox error={q.error} onRetry={q.reload} />
        )
      ) : !q.data ? (
        <Loading />
      ) : q.data.reports.length === 0 ? (
        <Empty>{status === "open" ? "No report is waiting." : "Nothing resolved yet."}</Empty>
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Reported</Th>
                <Th>Reason</Th>
                <Th>What they said</Th>
                <Th>{status === "open" ? "Filed" : "Resolved"}</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {q.data.reports.map((r) => (
                <tr key={r.id} className="hover:bg-sunken/50">
                  <Td>
                    <Target r={r} />
                  </Td>
                  <Td>
                    <Badge tone="amber">{REASON_LABEL[r.reason] ?? r.reason}</Badge>
                    {r.reporters > 1 && <div className="mt-0.5 text-[11px] text-muted">{r.reporters} reporters</div>}
                  </Td>
                  <Td className="max-w-xs text-muted">
                    <div className="line-clamp-2 break-words">{r.details || "–"}</div>
                    {r.status === "resolved" && (
                      <div className="mt-0.5 text-xs">
                        <Badge tone={r.action === "dismiss" ? "gray" : "red"}>{ACTIONS.find((x) => x.value === r.action)?.label ?? r.action}</Badge> {r.note}
                      </div>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-muted">{fmtDateTime(r.status === "open" ? r.createdAt : (r.resolvedAt ?? r.createdAt))}</Td>
                  <Td className="text-right">
                    {r.status === "open" && (
                      <Button small variant="primary" aria-label={`Review the report on ${r.targetLabel || r.targetId}`} onClick={() => setResolving(r)}>
                        Review…
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-muted">Page {stack.length + 1}</span>
            <div className="flex gap-2">
              <Button small disabled={stack.length === 0} onClick={() => setStack((s) => s.slice(0, -1))}>
                Previous
              </Button>
              <Button small disabled={!q.data.nextCursor} onClick={() => setStack((s) => [...s, q.data!.nextCursor!])}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}
      <Modal open={!!resolving} title="Review report" onClose={() => setResolving(null)} wide>
        {resolving && <Resolve report={resolving} onClose={() => setResolving(null)} onDone={q.reload} />}
      </Modal>
    </>
  );
}
