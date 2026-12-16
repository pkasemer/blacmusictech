"use client";

import Link from "next/link";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Chips } from "@/components/import-parts";
import { useToast } from "@/components/Shell";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { Badge, Button, Empty, ErrorBox, Loading, PageHeader, Pagination, SearchField, Table, Td, Th } from "@/components/ui";
import { api, ApiError, qs } from "@/lib/api";
import { CREDIT_LINKS_CHANGED, creditLinkError, linkActions, STATUS_LABEL, whoApproves, type CreditLink, type CreditLinkList, type LinkStatus } from "@/lib/creditLinks";
import { fmtDateTime } from "@/lib/format";
import { useApi, useDebounced, usePoll } from "@/lib/useApi";

const LIMIT = 25;
const TONE = { pending: "amber", approved: "green", declined: "red" } as const;

export default function CreditLinksPage() {
  const toast = useToast();
  const [status, setStatus] = useState<LinkStatus>("pending");
  const [text, setText] = useState("");
  const [offset, setOffset] = useState(0);
  const [declining, setDeclining] = useState<CreditLink | null>(null);
  const [busy, setBusy] = useState("");
  const term = useDebounced(text.trim());
  const q = useApi<CreditLinkList>(`/credit-links${qs({ status, q: term, limit: LIMIT, offset })}`);
  usePoll(status === "pending", q.reload, 30_000);
  const counts = q.data?.counts;

  const changed = () => {
    window.dispatchEvent(new Event(CREDIT_LINKS_CHANGED));
    q.reload();
  };
  const explain = (e: unknown) => (e instanceof ApiError ? creditLinkError(e.code, e.message) : "Could not save.");

  async function approve(l: CreditLink) {
    setBusy(l.id);
    try {
      await api(`/credit-links/${l.id}/approve`, { method: "POST" });
      toast(`${l.artist.name} now links to their profile`);
      changed();
    } catch (e) {
      toast(explain(e), "error");
      changed();
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <PageHeader
        title="Credit links"
        subtitle="A featured artist's name opens their profile only after the artist who owns it approves. The team approves for profiles nobody owns, and can decline any link."
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Chips
          label="Status"
          value={status}
          onChange={(v) => (setStatus(v), setOffset(0))}
          options={(["pending", "approved", "declined"] as const).map((s) => ({ value: s, label: STATUS_LABEL[s], count: counts ? counts[s] : "…" }))}
        />
        <SearchField aria-label="Search credit links" className="w-64" placeholder="Artist, release or song" value={text} onChange={(e) => (setText(e.target.value), setOffset(0))} />
      </div>
      {q.error ? (
        q.error.code === "not_available" || q.error.status === 404 ? (
          <Empty>The server has no credit links yet. It needs the latest Backend update.</Empty>
        ) : (
          <ErrorBox error={q.error} onRetry={q.reload} />
        )
      ) : !q.data ? (
        <Loading />
      ) : q.data.links.length === 0 ? (
        <Empty>{status === "pending" ? "No credit is waiting for approval." : `Nothing is ${STATUS_LABEL[status].toLowerCase()}.`}</Empty>
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Featured artist</Th>
                <Th>Release</Th>
                <Th>Status</Th>
                <Th>Asked</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {q.data.links.map((l) => {
                const can = linkActions(l);
                const note = whoApproves(l);
                return (
                  <tr key={l.id} className="hover:bg-sunken/50">
                    <Td>
                      <Link href={`/artists/${l.artist.id}`} className="inline-flex items-center gap-1 font-medium hover:underline">
                        {l.artist.name}
                        {l.artist.verified && <VerifiedBadge size={14} />}
                      </Link>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-3">
                        {l.release.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- from the API's own media host
                          <img src={l.release.coverUrl} alt="" className="size-10 shrink-0 rounded-control border border-line object-cover" />
                        ) : (
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-control border border-line bg-sunken text-[9px] text-faint">No cover</span>
                        )}
                        <div className="min-w-0">
                          <Link href={`/releases/${l.release.id}`} className="block truncate font-medium hover:underline">
                            {l.release.title}
                          </Link>
                          <div className="truncate text-xs text-muted">
                            {l.release.artist.name}
                            {l.track ? ` · on “${l.track.title}”` : " · every song"}
                          </div>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={TONE[l.status]}>{STATUS_LABEL[l.status]}</Badge>
                      {note && <div className="mt-0.5 max-w-52 text-[11px] text-muted">{note}</div>}
                      {l.status === "approved" && l.approver === "team" && <div className="mt-0.5 text-[11px] text-muted">Approved by the team</div>}
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{fmtDateTime(l.status === "pending" ? l.createdAt : (l.decidedAt ?? l.createdAt))}</Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-2">
                        {can.decline && (
                          <Button small disabled={busy === l.id} aria-label={`Decline the link to ${l.artist.name} on ${l.release.title}`} onClick={() => setDeclining(l)}>
                            {l.status === "approved" ? "Unlink" : "Decline"}
                          </Button>
                        )}
                        {can.approve && (
                          <Button small variant="primary" disabled={busy === l.id} aria-label={`Approve the link to ${l.artist.name} on ${l.release.title}`} onClick={() => void approve(l)}>
                            {busy === l.id ? "Approving…" : "Approve"}
                          </Button>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <Pagination total={q.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
        </>
      )}
      <ConfirmDialog
        open={!!declining}
        title={declining?.status === "approved" ? `Unlink ${declining.artist.name}?` : `Decline the link to ${declining?.artist.name ?? ""}?`}
        description="Their name stays on the credit as plain text and nothing shows on their profile. A decline is final: saving the credits again does not ask them again. Removing the featured artist from the release and naming them again asks again."
        confirmLabel={declining?.status === "approved" ? "Unlink" : "Decline"}
        onClose={() => setDeclining(null)}
        onConfirm={async () => {
          if (!declining) return;
          try {
            await api(`/credit-links/${declining.id}/decline`, { method: "POST" });
            toast("Link declined");
            changed();
          } catch (e) {
            toast(explain(e), "error");
            changed();
          }
        }}
      />
    </>
  );
}
