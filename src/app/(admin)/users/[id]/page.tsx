"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { usePageTitle } from "@/components/page-meta";
import { DeleteDialog, ReasonDialog } from "@/components/Dialogs";
import { PreferenceCard } from "@/components/PreferenceGraph";
import { SuggestionsCard } from "@/components/Suggestions";
import { useToast } from "@/components/Shell";
import { Badge, Button, Card, ErrorBox, KV, Loading, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtBytes, fmtDate, fmtDateTime } from "@/lib/format";
import { platformLabel, sourceLabel } from "@/lib/platform";
import type { UserDeletionPreview, UserDetail } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export default function UserPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const q = useApi<UserDetail>(`/users/${id}`);
  const [dlg, setDlg] = useState<"ban" | "unban" | "delete" | null>(null);
  const [marking, setMarking] = useState(false);
  const u = q.data;
  usePageTitle(u?.displayName, "user");
  const isAdmin = u?.role === "admin";

  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} />;
  if (!u) return <Loading />;

  const setSignals = async (excluded: boolean) => {
    setMarking(true);
    try {
      await api(`/users/${u.id}/signals`, { method: "PUT", body: { excluded } });
      toast(excluded ? "Left out of recommendations" : "Counted in recommendations again");
      q.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save", "error");
    } finally {
      setMarking(false);
    }
  };

  return (
    <>
      <PageHeader
        back={{ href: "/users", label: "Users" }}
        title={u.displayName}
        subtitle={u.email}
        actions={
          isAdmin ? (
            <Badge tone="purple">Administrator accounts cannot be banned or deleted here</Badge>
          ) : (
            <>
              {u.banned ? <Button onClick={() => setDlg("unban")}>Unban</Button> : <Button variant="danger" onClick={() => setDlg("ban")}>Ban user</Button>}
              <Button variant="danger" onClick={() => setDlg("delete")}>
                Delete user
              </Button>
            </>
          )
        }
      />
      {u.ban && (
        <div role="status" className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <strong>Banned</strong> on {fmtDateTime(u.ban.at)}. Team reason: {u.ban.reason}
          {u.ban.publicReason !== undefined && <div className="mt-1 whitespace-pre-wrap break-words">{u.ban.publicReason ? `Shown to the user: ${u.ban.publicReason}` : "Nothing about the reason is shown to the user."}</div>}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Account">
          <KV
            items={[
              ["Role", u.role === "admin" ? <Badge tone="purple">Admin</Badge> : "User"],
              ["Email", <>{u.email} {u.emailVerified ? <Badge tone="green">verified</Badge> : <Badge tone="amber">not verified</Badge>}</>],
              ["Sign-in methods", Object.entries(u.signIn).filter(([, on]) => on).map(([k]) => k).join(", ") || "–"],
              ["Joined", fmtDate(u.createdAt)],
              ...(u.joinedOn !== undefined ? [["Joined with", platformLabel(u.joinedOn)] as [string, string]] : []),
              ["Last seen", fmtDateTime(u.lastSeenAt)],
              ["Push notifications", u.pushEnabled ? "On" : "Off"],
            ]}
          />
          {u.signalsExcluded !== undefined && (
            <div className="mt-3 border-t pt-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">Recommendation signals</span>
                {u.signalsExcluded ? <Badge tone="amber">Left out</Badge> : <Badge tone="green">Counted</Badge>}
                {!isAdmin && (
                  <Button disabled={marking} onClick={() => setSignals(!u.signalsExcluded)}>
                    {u.signalsExcluded ? "Count this account" : "Mark as staff or test account"}
                  </Button>
                )}
              </div>
              <p className="mt-1 text-muted">
                {isAdmin
                  ? "Administrators are always left out."
                  : "Leave out staff and test accounts, so their listening, likes and follows don't shape what other listeners are offered. The account itself works as before."}
              </p>
            </div>
          )}
        </Card>
        <Card title="Activity">
          <KV
            items={[
              ["Artist profile", u.artist ? <Link className="text-brand hover:underline" href={`/artists/${u.artist.id}`}>{u.artist.name}</Link> : "None"],
              ["Playlists", u.counts.playlists],
              ["Following", `${u.counts.followedArtists} artists`],
              ["Saved items", u.counts.savedItems],
            ]}
          />
        </Card>
      </div>
      {u.devices && (
        <div className="mt-4">
          <Card title="Phones seen">
            {u.devices.length === 0 ? (
              <p className="text-sm text-muted">No phone has been seen for this account yet.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {u.devices.map((d, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <span className="font-medium">{platformLabel(d.platform)}</span>
                    {d.deviceName && <span className="break-words">{d.deviceName}</span>}
                    <span className="text-xs text-muted">{sourceLabel(d.source)}</span>
                    <span className="ml-auto text-xs text-muted">Last seen {fmtDateTime(d.lastSeenAt)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted">These are phones seen since, which may differ from the one the account was made with. &quot;Unknown&quot; means the app did not say when they joined.</p>
          </Card>
        </div>
      )}
      <div className="mt-4">
        <PreferenceCard key={u.id} userId={u.id} name={u.displayName} />
      </div>
      <div className="mt-4">
        <SuggestionsCard key={u.id} userId={u.id} name={u.displayName} />
      </div>

      <ReasonDialog
        open={dlg === "ban"}
        title={`Ban ${u.displayName}?`}
        description={
          <>
            They are signed out immediately and cannot sign in. Their public playlists are hidden{u.artist ? `, and their artist profile "${u.artist.name}" and releases are hidden too` : ""}. You can unban them later.
          </>
        }
        confirmLabel="Ban user"
        reasonLabel="Reason (only your team sees this)"
        shown={{ label: "Reason shown to the user (optional)", hint: "They can read this when they ask for a review. Leave empty to show no details." }}
        danger
        onClose={() => setDlg(null)}
        onSubmit={async (reason, publicReason) => {
          await api(`/users/${u.id}/ban`, { method: "POST", body: { reason, ...(publicReason ? { publicReason } : {}) } });
          toast("User banned");
          q.reload();
        }}
      />
      <ReasonDialog
        open={dlg === "unban"}
        title={`Unban ${u.displayName}?`}
        description="They can sign in again and their content becomes visible again."
        confirmLabel="Unban"
        reasonLabel="Note"
        required={false}
        onClose={() => setDlg(null)}
        onSubmit={async (note) => {
          await api(`/users/${u.id}/unban`, { method: "POST", body: { note } });
          toast("User unbanned");
          q.reload();
        }}
      />
      <DeleteDialog<UserDeletionPreview>
        open={dlg === "delete"}
        title={`Delete ${u.email}?`}
        previewPath={`/users/${u.id}/deletion-preview`}
        describe={(p) => [
          `The account ${u.email} and ${p.sessions} sign-in session${p.sessions === 1 ? "" : "s"}`,
          !p.artist ? "No artist profile" : p.artist.returnsToCatalog ? `Not deleted: the artist "${p.artist.name}" returns to the catalog with the songs your team uploaded` : `The artist profile "${p.artist.name}"`,
          `${p.releases} release${p.releases === 1 ? "" : "s"} with ${p.tracks} track${p.tracks === 1 ? "" : "s"} and their audio files (${fmtBytes(p.storageBytes)})`,
          `${p.playlists} playlist${p.playlists === 1 ? "" : "s"}, ${p.libraryItems} saved library item${p.libraryItems === 1 ? "" : "s"} and ${p.uploads} unfinished upload${p.uploads === 1 ? "" : "s"}`,
        ]}
        confirmValue={u.email}
        confirmHint={`Type ${u.email} to confirm`}
        onClose={() => setDlg(null)}
        onDelete={async (reason) => {
          await api(`/users/${u.id}`, { method: "DELETE", body: { reason, confirmEmail: u.email } });
          toast("User deleted");
          router.replace("/users");
        }}
      />
    </>
  );
}
