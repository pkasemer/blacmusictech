"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, qs } from "@/lib/api";
import { albumChoice, canSelect, everyRelease, MAX_COMBINE } from "@/lib/artistReleases";
import { whyNotSelectable } from "@/lib/bulk";
import type { ReleaseList, ReleaseRow } from "@/lib/types";
import { useApi, useDebounced } from "@/lib/useApi";
import { VisibilityBadge } from "./badges";
import { BulkPublishDialog, SelectBox } from "./BulkPublish";
import { CombineDialog } from "./CombineReleases";
import { Chips } from "./import-parts";
import { ReleaseArt } from "./ReleaseArt";
import { useToast } from "./Shell";
import { Button, Card, ErrorBox, Loading, Pagination, SearchField, Select, Table, Td, Th } from "./ui";

type State = "" | "draft" | "scheduled" | "public";
const EMPTY: Record<State, string> = { "": "No releases match.", draft: "No drafts match.", scheduled: "Nothing scheduled matches.", public: "No public releases match." };

/** How many of the artist's releases are in one state (the list's own total, without reading the rows). */
function useCount(artistId: string, visibility: State) {
  return useApi<ReleaseList>(`/releases${qs({ artistId, visibility, limit: 1 })}`);
}

/** An artist's releases: filter and search all of them, select across pages, then publish or make an album. */
export function ArtistReleases({ artistId, artistName, banned, className, onChanged }: { artistId: string; artistName: string; banned: boolean; className?: string; onChanged: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [state, setState] = useState<State>("");
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [perPage, setPerPage] = useState(10);
  const [offset, setOffset] = useState(0);
  const term = useDebounced(search.trim());
  const filter = { artistId, visibility: state, type, q: term };
  const list = useApi<ReleaseList>(`/releases${qs({ ...filter, limit: perPage, offset })}`);
  // the last release of a page was removed: go back to the start rather than show an empty page
  if (offset > 0 && !list.loading && list.data && list.data.releases.length === 0) setOffset(0);
  const counts = { "": useCount(artistId, ""), draft: useCount(artistId, "draft"), scheduled: useCount(artistId, "scheduled"), public: useCount(artistId, "public") };

  // kept by id, so a selection survives changing page, filter or search
  const [picked, setPicked] = useState<ReadonlyMap<string, ReleaseRow>>(() => new Map());
  const [publishing, setPublishing] = useState(false);
  const [combining, setCombining] = useState(false);
  const [gathering, setGathering] = useState(false);
  const select = (rows: ReleaseRow[], on: boolean) =>
    setPicked((old) => {
      const next = new Map(old);
      for (const r of rows) {
        if (on) next.set(r.id, r);
        else next.delete(r.id);
      }
      return next;
    });

  const rows = list.data?.releases ?? [];
  const onPage = banned ? [] : rows.filter(canSelect);
  const pickedOnPage = onPage.filter((r) => picked.has(r.id)).length;
  const chosen = [...picked.values()];
  const toPublish = chosen.filter((r) => !whyNotSelectable(r));
  const album = albumChoice(chosen);
  const hidden = chosen.filter((r) => !rows.some((x) => x.id === r.id)).length;
  const total = list.data?.total ?? 0;

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setOffset(0);
  };

  async function selectAllMatching() {
    setGathering(true);
    try {
      select((await everyRelease(filter)).filter(canSelect), true);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Could not read all the releases.", "error");
    } finally {
      setGathering(false);
    }
  }

  const readAgain = () => {
    list.reload();
    for (const c of Object.values(counts)) c.reload();
    onChanged();
  };

  return (
    <Card
      title={counts[""].data ? `Releases (${counts[""].data.total})` : "Releases"}
      className={className}
      actions={
        !banned && (counts[""].data?.total ?? 0) >= 2 ? (
          <Button small onClick={() => setCombining(true)}>
            Make album or EP
          </Button>
        ) : undefined
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Chips<State>
          label="State"
          value={state}
          onChange={reset(setState)}
          options={[
            { value: "", label: "All", count: counts[""].data?.total ?? "…" },
            { value: "draft", label: "Drafts", count: counts.draft.data?.total ?? "…" },
            { value: "scheduled", label: "Scheduled", count: counts.scheduled.data?.total ?? "…" },
            { value: "public", label: "Public", count: counts.public.data?.total ?? "…" },
          ]}
        />
        <SearchField aria-label="Search this artist's releases" placeholder="Search by title…" className="min-w-40 flex-1" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
        <Select aria-label="Type" value={type} onChange={(e) => reset(setType)(e.target.value)}>
          <option value="">Singles and albums</option>
          <option value="single">Singles</option>
          <option value="album">Albums and EPs</option>
        </Select>
        <Select aria-label="Releases per page" value={String(perPage)} onChange={(e) => reset(setPerPage)(Number(e.target.value))}>
          {[10, 25, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n} per page
            </option>
          ))}
        </Select>
      </div>

      {chosen.length > 0 && (
        <div role="region" aria-label="Selected releases" className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-ink/30 bg-primary-soft px-3 py-2 text-sm">
          <span className="font-medium" aria-live="polite">
            {chosen.length} selected{hidden ? ` (${hidden} not shown here)` : ""}
          </span>
          {album.hint && <span className="text-xs text-muted">{album.hint}</span>}
          <div className="ml-auto flex flex-wrap gap-2">
            <Button small onClick={() => setPicked(new Map())}>
              Clear
            </Button>
            {toPublish.length > 0 && (
              <Button small onClick={() => setPublishing(true)}>
                Publish {toPublish.length}
              </Button>
            )}
            <Button small variant="primary" disabled={!album.ready} onClick={() => setCombining(true)}>
              Make album or EP
            </Button>
          </div>
        </div>
      )}

      {list.error ? (
        <ErrorBox error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">{(counts[""].data?.total ?? 0) === 0 ? "No releases." : state === "draft" && !term && !type ? "No drafts: none of this artist's releases is waiting to be published." : EMPTY[state]}</p>
      ) : (
        <>
          {!banned && total > rows.length && (
            <div className="mb-2 text-right">
              <Button small variant="ghost" disabled={gathering} onClick={() => void selectAllMatching()}>
                {gathering ? "Selecting…" : `Select all ${total}${state || term || type ? " that match" : ""}`}
              </Button>
            </div>
          )}
          <Table>
            <thead>
              <tr>
                <Th className="w-10">
                  <SelectBox
                    label={onPage.length === 0 ? "Nothing here can be selected" : "Select every release on this page"}
                    disabled={onPage.length === 0}
                    checked={onPage.length > 0 && pickedOnPage === onPage.length}
                    mixed={pickedOnPage > 0}
                    onChange={(on) => select(onPage, on)}
                  />
                </Th>
                <Th>Title</Th>
                <Th>State</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td>
                    <SelectBox label={banned ? "This artist is banned" : r.takenDown ? "Taken down: restore it first" : r.trackCount === 0 ? "No tracks yet" : `Select ${r.title}`} disabled={banned || !canSelect(r)} checked={picked.has(r.id)} onChange={(on) => select([r], on)} />
                  </Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <ReleaseArt r={r} onChanged={list.reload} />
                      <div className="min-w-0">
                        <Link href={`/releases/${r.id}`} className="font-medium hover:underline">
                          {r.title}
                        </Link>
                        <div className="text-xs text-muted">
                          {r.kind ?? r.type} · {r.trackCount} track{r.trackCount === 1 ? "" : "s"}
                        </div>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <VisibilityBadge v={r.visibility} takenDown={r.takenDown} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination total={total} limit={perPage} offset={offset} onChange={setOffset} />
        </>
      )}
      {!banned && <p className="mt-2 text-xs text-muted">Tick releases to publish them or make them into one album or EP (2 to {MAX_COMBINE}). Your ticks stay while you search, filter and change page.</p>}

      <CombineDialog
        open={combining}
        artistId={artistId}
        artistName={artistName}
        preselected={album.ids}
        onClose={() => setCombining(false)}
        onDone={(releaseId) => {
          toast("Releases combined");
          router.push(`/releases/${releaseId}`);
        }}
      />
      <BulkPublishDialog
        open={publishing}
        items={toPublish}
        onClose={() => setPublishing(false)}
        onFinished={(ids) => {
          setPicked((old) => new Map([...old].filter(([id]) => !ids.includes(id))));
          readAgain();
        }}
      />
    </Card>
  );
}
