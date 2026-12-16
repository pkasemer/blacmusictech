"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArtistFilter, type PickedArtist } from "@/components/ArtistFilter";
import { BulkBar, BulkDialog, type BulkKind } from "@/components/BulkMetadata";
import { SelectAllRow, SelectBox } from "@/components/BulkPublish";
import { Chips } from "@/components/import-parts";
import { MetadataStatusBadge } from "@/components/metadata-parts";
import { useToast } from "@/components/Shell";
import { Badge, Button, Empty, ErrorBox, Input, Loading, PageHeader, Pagination, Select, Table, Td, Th } from "@/components/ui";
import { qs } from "@/lib/api";
import { QUEUES, REQUIRED_LABEL, type Queue, type QueueList, type Taxonomy } from "@/lib/metadata";
import { everyTrackId, MAX_SELECT } from "@/lib/bulkMetadata";
import { useApi, useDebounced } from "@/lib/useApi";

const NONE: ReadonlySet<string> = new Set();

export default function MetadataReviewPage() {
  const router = useRouter();
  const params = useSearchParams();
  // the chosen queue lives in the address, so coming back from a track returns to it
  const asked = params.get("queue");
  const queue: Queue = QUEUES.find((x) => x.value === asked)?.value ?? "pending_review";
  const [artist, setArtist] = useState<PickedArtist | null>(null);
  const [releaseType, setType] = useState("");
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const [perPage, setPerPage] = useState(25);
  const toast = useToast();
  const term = useDebounced(q);
  const filter = { queue, artistId: artist?.id ?? "", releaseType, q: term };
  const list = useApi<QueueList>(`/metadata/tracks${qs({ ...filter, limit: perPage, offset })}`);
  const unavailable = list.error?.code === "not_available" || list.error?.status === 404;
  const data = list.data;
  const tax = useApi<Taxonomy>("/taxonomy");
  const [bulk, setBulk] = useState<BulkKind | null>(null);
  const [gathering, setGathering] = useState(false);
  // ticks belong to one queue and filter and are kept across its pages; the preview names every track before a change
  const key = JSON.stringify(filter);
  const [picked, setPicked] = useState<{ key: string; ids: ReadonlySet<string> }>({ key: "", ids: NONE });
  const ticked = picked.key === key ? picked.ids : NONE;
  const selected = [...ticked];
  const shown = data?.tracks.map((t) => t.trackId) ?? [];
  const onPage = shown.filter((id) => ticked.has(id)).length;
  const select = (ids: string[], on: boolean) =>
    setPicked((old) => {
      const next = new Set(old.key === key ? old.ids : NONE);
      for (const id of ids) {
        if (!on) next.delete(id);
        else if (next.size < MAX_SELECT) next.add(id);
      }
      return { key, ids: next };
    });
  const clear = () => setPicked({ key, ids: NONE });
  // Shift-click ticks (or unticks) everything between the last row clicked and this one
  const anchor = useRef<number | null>(null);
  const pick = (row: number, on: boolean, shift?: boolean) => {
    const from = shift && anchor.current !== null ? anchor.current : row;
    select(shown.slice(Math.min(from, row), Math.max(from, row) + 1), on);
    anchor.current = row;
  };
  // with no queue in the address, open the first queue that has something in it rather than an empty one
  const counts = data?.counts;
  useEffect(() => {
    if (asked || !counts || counts[queue] > 0) return;
    const first = QUEUES.find((x) => counts[x.value] > 0);
    if (first) router.replace(`/metadata?queue=${first.value}`);
  }, [asked, counts, queue, router]);
  // the last tracks of a page left the queue: go back to the start rather than show an empty page
  if (offset > 0 && !list.loading && data && data.tracks.length === 0) setOffset(0);

  async function selectAll() {
    setGathering(true);
    try {
      select(await everyTrackId(filter), true);
    } catch {
      toast("Could not read the whole queue. Try again.", "error");
    } finally {
      setGathering(false);
    }
  }

  return (
    <>
      <PageHeader title="Metadata review" subtitle="Work through tracks that need attention. Open a track to complete or verify its metadata." />
      {unavailable ? (
        <Empty>The review queue is not available on the server yet. It appears here once the server has been updated.</Empty>
      ) : (
        <>
          <Chips
            label="Queue"
            value={queue}
            onChange={(v) => {
              setOffset(0);
              router.replace(`/metadata?queue=${v}`);
            }}
            options={QUEUES.map((x) => ({ value: x.value, label: x.label, count: data ? data.counts[x.value] : "…" }))}
          />
          <div className="my-4 flex flex-wrap gap-2">
            <ArtistFilter value={artist} onChange={(a) => (setArtist(a), setOffset(0))} />
            <Select aria-label="Release type" value={releaseType} onChange={(e) => (setType(e.target.value), setOffset(0))}>
              <option value="">All release types</option>
              <option value="single">Singles</option>
              <option value="album">Albums and EPs</option>
            </Select>
            <Input aria-label="Search tracks" className="max-w-xs" placeholder="Track or release title" value={q} onChange={(e) => (setQ(e.target.value), setOffset(0))} />
            <Select aria-label="Tracks per page" value={String(perPage)} onChange={(e) => (setPerPage(Number(e.target.value)), setOffset(0))}>
              {[25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} per page
                </option>
              ))}
            </Select>
          </div>
          {list.error && <ErrorBox error={list.error} onRetry={list.reload} />}
          {!data && !list.error && <Loading />}
          {data && data.tracks.length === 0 && <Empty>Nothing is in this queue.</Empty>}
          {data && data.tracks.length > 0 && (
            <>
              <BulkBar count={selected.length} elsewhere={selected.length - onPage} onChange={() => setBulk("change")} onVerify={() => setBulk("verify")} onClear={clear} />
              <SelectAllRow total={data.total} shown={shown.length} onPage={onPage} selected={selected.length} max={MAX_SELECT} noun="tracks" busy={gathering} onAll={() => void selectAll()} />
              <Table>
                <thead>
                  <tr>
                    <Th className="w-10">
                      <SelectBox label="Select every track on this page" checked={onPage === shown.length} mixed={onPage > 0} onChange={(on) => select(shown, on)} />
                    </Th>
                    <Th>Track</Th>
                    <Th>Release</Th>
                    <Th>Missing</Th>
                    <Th>Status</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {data.tracks.map((t, row) => (
                    <tr key={t.trackId} className={ticked.has(t.trackId) ? "bg-primary-soft/40" : "hover:bg-sunken/50"}>
                      <Td>
                        <SelectBox label={`Select ${t.title}`} checked={ticked.has(t.trackId)} onChange={(on, shift) => pick(row, on, shift)} />
                      </Td>
                      <Td>
                        <div className="font-medium">{t.title}</div>
                        <div className="text-xs text-muted">{t.artist.name}</div>
                      </Td>
                      <Td>
                        <Link href={`/releases/${t.releaseId}`} className="hover:text-primary">
                          {t.releaseTitle}
                        </Link>
                      </Td>
                      <Td>
                        {t.missingRequired.length ? (
                          <div className="flex flex-wrap gap-1">
                            {t.missingRequired.map((f) => (
                              <Badge key={f} tone="amber">
                                {REQUIRED_LABEL[f] ?? f}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted">–</span>
                        )}
                      </Td>
                      <Td>
                        <MetadataStatusBadge status={t.status} />
                      </Td>
                      <Td className="text-right">
                        <Link href={`/releases/${t.releaseId}/tracks/${t.trackId}`} aria-label={`Open metadata of ${t.title}`}>
                          <Button small>Open</Button>
                        </Link>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination total={data.total} limit={perPage} offset={offset} onChange={setOffset} />
            </>
          )}
        </>
      )}
      {tax.data && <BulkDialog kind={bulk} trackIds={selected} tax={tax.data} onClose={() => setBulk(null)} onApplied={() => (clear(), list.reload())} onPartly={list.reload} />}
    </>
  );
}
