"use client";

import Link from "next/link";
import { useState } from "react";
import { Chips } from "@/components/import-parts";
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pagination, SearchField, Select } from "@/components/ui";
import { qs } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { inquiryError, isAppeal, isApplication, STATUS_LABEL, STATUS_TONE, type InquiryList, type InquiryRow, type InquiryStatus } from "@/lib/inquiries";
import { useApi, useDebounced, usePoll } from "@/lib/useApi";

const LIMIT = 25;

function Row({ r }: { r: InquiryRow }) {
  return (
    <li>
      <Link href={`/enquiries/${r.id}`} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3 hover:bg-sunken/60">
        <span className="min-w-0 flex-1 basis-56">
          <span className={`block truncate text-sm ${r.status === "new" ? "font-semibold" : "font-medium"}`}>{r.name}</span>
          <span className="block truncate text-xs text-muted">{r.email}</span>
          <span className="mt-0.5 line-clamp-2 break-words text-xs text-muted">{r.excerpt}</span>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={isAppeal(r.topic) ? "red" : isApplication(r.topic) ? "purple" : "gray"}>{r.topicLabel}</Badge>
          <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
        </span>
        <span className="w-full text-xs text-muted sm:w-40 sm:text-right">{fmtDateTime(r.createdAt)}</span>
      </Link>
    </li>
  );
}

export default function EnquiriesPage() {
  const [status, setStatus] = useState<InquiryStatus | "">("new");
  const [topic, setTopic] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const term = useDebounced(search.trim());
  const q = useApi<InquiryList>(`/inquiries${qs({ status, topic, q: term, limit: LIMIT, offset })}`);
  usePoll(true, q.reload, 60_000);
  const d = q.data;
  // the last message of a page was moved or removed: go back to the start rather than show an empty page
  if (offset > 0 && !q.loading && d && d.inquiries.length === 0) setOffset(0);

  const count = (s: InquiryStatus) => d?.counts[s] ?? "…";
  const topics = d?.topics ?? [];
  const options = (list: InquiryList["topics"]) =>
    list.map((t) => (
      <option key={t.id} value={t.id}>
        {t.label}
      </option>
    ));

  return (
    <>
      <PageHeader title="Enquiries" subtitle="Messages and job applications sent through the website, and appeals against suspensions. They are deleted automatically after two years." />
      {q.error?.code === "not_available" ? (
        <Empty>{inquiryError("not_available", "")}</Empty>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Chips<InquiryStatus | "">
              label="Status"
              value={status}
              onChange={(v) => (setStatus(v), setOffset(0))}
              options={[
                { value: "new", label: "New", count: count("new") },
                { value: "open", label: "Open", count: count("open") },
                { value: "closed", label: "Closed", count: count("closed") },
                { value: "", label: "All", count: d ? d.counts.new + d.counts.open + d.counts.closed : "…" },
              ]}
            />
            <SearchField aria-label="Search messages" placeholder="Search name, email or message…" className="min-w-48 flex-1" value={search} onChange={(e) => (setSearch(e.target.value), setOffset(0))} />
            <Select aria-label="Topic" value={topic} onChange={(e) => (setTopic(e.target.value), setOffset(0))}>
              <option value="">All topics</option>
              <optgroup label="Enquiries">{options(topics.filter((t) => !isApplication(t.id)))}</optgroup>
              <optgroup label="Job applications">{options(topics.filter((t) => isApplication(t.id)))}</optgroup>
            </Select>
          </div>
          {q.error ? (
            <ErrorBox error={q.error} onRetry={q.reload} />
          ) : !d ? (
            <Loading />
          ) : d.inquiries.length === 0 ? (
            <Empty>{term || topic ? "No messages match." : status === "new" ? "No new messages." : "Nothing here."}</Empty>
          ) : (
            <>
              <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-panel">
                {d.inquiries.map((r) => (
                  <Row key={r.id} r={r} />
                ))}
              </ul>
              <Pagination total={d.total} limit={LIMIT} offset={offset} onChange={setOffset} />
            </>
          )}
        </>
      )}
    </>
  );
}
