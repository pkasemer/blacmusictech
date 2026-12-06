"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { usePageTitle } from "@/components/page-meta";
import { useToast } from "@/components/Shell";
import { Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader, Textarea } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { INQUIRIES_CHANGED, inquiryError, isAppeal, MAX_NOTE, phoneLink, replyLink, STATUS_LABEL, STATUS_TONE, userHref, webLink, type Inquiry, type InquiryStatus } from "@/lib/inquiries";
import { useApi } from "@/lib/useApi";

const explain = (e: unknown) => (e instanceof ApiError ? inquiryError(e.code, e.message) : "Something went wrong.");
const changed = () => window.dispatchEvent(new Event(INQUIRIES_CHANGED));

export default function EnquiryPage() {
  const { id } = useParams<{ id: string }>();
  const q = useApi<Inquiry>(`/inquiries/${id}`);
  const d = q.data;
  // the topic, not the sender's name: titles can be kept in the browser as favourites
  usePageTitle(d?.topicLabel, "enquiry", false);

  if (q.error && !d) return q.error.code === "not_found" || q.error.code === "not_available" ? <Empty>{inquiryError(q.error.code, "")}</Empty> : <ErrorBox error={q.error} onRetry={q.reload} />;
  if (!d) return <Loading />;
  return <Message key={d.id} d={d} onChanged={q.reload} />;
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm">
      <dt className="w-24 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 basis-48 break-all">{children}</dd>
    </div>
  );
}

function Message({ d, onChanged }: { d: Inquiry; onChanged: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [note, setNote] = useState(d.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const noteId = useId();
  const web = webLink(d.link);
  const tel = phoneLink(d.phone);
  const account = userHref(d.userId);

  async function save(body: { status?: InquiryStatus; note?: string }, done: string) {
    setBusy(true);
    setError("");
    try {
      await api(`/inquiries/${d.id}`, { method: "PATCH", body });
      toast(done);
      changed();
      onChanged();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={d.name}
        mark={<Badge tone={STATUS_TONE[d.status]}>{STATUS_LABEL[d.status]}</Badge>}
        subtitle={`${d.topicLabel} · sent ${fmtDateTime(d.createdAt)}`}
        actions={
          <a href={replyLink(d.email, d.topicLabel)} className="inline-flex h-8 items-center rounded-control bg-primary px-3 text-sm font-medium text-white hover:bg-primary-dark">
            Reply by email
          </a>
        }
      />
      <div className="max-w-3xl space-y-4">
        {account && (
          <Card title={isAppeal(d.topic) ? "Appeal against a suspension" : "Account"}>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {isAppeal(d.topic) && <p className="min-w-0 flex-1 basis-60 text-muted">Closing or deleting this message does not unban or email anyone. Unban on the user page, then reply by email.</p>}
              <Link href={account} className="inline-flex h-8 items-center rounded-control border border-line bg-panel px-3 font-medium hover:bg-sunken">
                Open the user’s account
              </Link>
            </div>
          </Card>
        )}
        <Card title="Message">
          <p className="whitespace-pre-wrap break-words text-sm leading-6">{d.message}</p>
        </Card>
        <Card title="Contact">
          <dl className="space-y-2">
            <Line label="Email">
              <a href={replyLink(d.email, d.topicLabel)} className="hover:underline">
                {d.email}
              </a>
            </Line>
            <Line label="Phone">{!d.phone ? <span className="text-muted">Not given</span> : tel ? <a href={tel} className="hover:underline">{d.phone}</a> : d.phone}</Line>
            <Line label="Work link">
              {!d.link ? (
                <span className="text-muted">Not given</span>
              ) : web ? (
                <a href={web} target="_blank" rel="noopener noreferrer" className="underline">
                  {d.link}
                </a>
              ) : (
                d.link
              )}
            </Line>
          </dl>
          {d.link && <p className="mt-3 text-xs text-muted">The sender typed this link. Open it only if the address looks right.</p>}
        </Card>
        <Card title="Follow-up">
          <div className="space-y-3">
            <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
              {(["new", "open", "closed"] as const).map((s) => (
                <Button key={s} small variant={d.status === s ? "primary" : undefined} aria-pressed={d.status === s} disabled={busy} onClick={() => d.status !== s && void save({ status: s }, `Marked ${STATUS_LABEL[s].toLowerCase()}`)}>
                  {STATUS_LABEL[s]}
                </Button>
              ))}
            </div>
            <div>
              <label htmlFor={noteId} className="mb-1 block text-sm font-medium">
                Team note
              </label>
              <Textarea id={noteId} rows={4} className="w-full" maxLength={MAX_NOTE} value={note} placeholder="Only administrators see this." onChange={(e) => setNote(e.target.value)} />
            </div>
            {error && <ErrorBox error={error} />}
            <div className="flex flex-wrap items-center gap-3">
              <Button small disabled={busy || note.trim() === d.note} onClick={() => void save({ note: note.trim() }, "Note saved")}>
                Save note
              </Button>
              {d.handledBy && (
                <span className="text-xs text-muted">
                  Last handled by {d.handledBy}, {fmtDateTime(d.updatedAt)}
                </span>
              )}
              <Button small variant="danger" className="ml-auto" onClick={() => setDeleting(true)}>
                Delete
              </Button>
            </div>
          </div>
        </Card>
      </div>
      <ConfirmDialog
        open={deleting}
        title="Delete this message?"
        description={`The message from ${d.name} and the team's note are removed for good.`}
        confirmLabel="Delete message"
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          try {
            await api(`/inquiries/${d.id}`, { method: "DELETE" });
          } catch (e) {
            // already gone is as good as deleted
            if (!(e instanceof ApiError) || e.code !== "not_found") throw e;
          }
          toast("Message deleted");
          changed();
          router.push("/enquiries");
        }}
      />
    </>
  );
}
