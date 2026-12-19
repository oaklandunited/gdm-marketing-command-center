import { useState } from "react";
import { AlertCircle, AlertTriangle, Check, Clock, Pencil, Trash2, X } from "lucide-react";
import { Button } from "../components/Button";
import { Badge } from "../components/Badge";
import { Checkbox } from "../components/Checkbox";
import { Skeleton } from "../components/Skeleton";
import { Textarea } from "../components/Textarea";
import { DraftEditor } from "../components/DraftEditor";
import { ToggleGroup, ToggleGroupItem } from "../components/ToggleGroup";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/Select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/Dialog";
import { useDraftList } from "../helpers/useDraftList";
import { useComposerOptions } from "../helpers/useComposerOptions";
import { useDraftMutations } from "../helpers/useDraftMutations";
import { platformLabel } from "../helpers/platformLabel";
import { toast } from "../helpers/toast";
import type { DraftItem } from "../endpoints/drafts/list_GET.schema";
import styles from "./approvals.module.css";

type Status = "pending_approval" | "draft" | "scheduled" | "failed" | "rejected";
const TABS: { value: Status; label: string }[] = [
  { value: "pending_approval", label: "Waiting" },
  { value: "draft", label: "Drafts" },
  { value: "scheduled", label: "Scheduled" },
  { value: "failed", label: "Failed" },
  { value: "rejected", label: "Rejected" },
];

const when = (draft: DraftItem) =>
  draft.useQueue
    ? "Next queue slot"
    : draft.scheduledFor
      ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(draft.scheduledFor))
      : "No time set";

export default function ApprovalsPage() {
  const [status, setStatus] = useState<Status>("pending_approval");
  const [brand, setBrand] = useState("all");
  const [selected, setSelected] = useState<number[]>([]);
  const [approveIds, setApproveIds] = useState<number[] | null>(null);
  const [rejectIds, setRejectIds] = useState<number[] | null>(null);
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState<DraftItem | null>(null);
  const list = useDraftList({ status, brand });
  const options = useComposerOptions();
  const { decide } = useDraftMutations();

  const drafts = list.data?.drafts ?? [];
  const counts = list.data?.counts;
  const toApprove = drafts.filter((d) => approveIds?.includes(d.id));

  const runDecision = (ids: number[], decision: "approve" | "reject" | "cancel", note: string | null = null) => {
    decide.mutate(
      { ids, decision, reason: note },
      {
        onSuccess: ({ results }) => {
          const good = results.filter((r) => ["scheduled", "rejected", "cancelled"].includes(r.outcome));
          const bad = results.filter((r) => ["blocked", "failed", "skipped"].includes(r.outcome));
          const verb = decision === "approve" ? "scheduled in Zernio" : decision === "reject" ? "rejected" : "cancelled";
          if (good.length > 0) toast.success(`${good.length} post${good.length === 1 ? "" : "s"} ${verb}`);
          if (bad.length > 0) {
            toast.error(`${bad.length} couldn't be ${decision === "approve" ? "scheduled" : verb}`, {
              description: bad[0].message ?? undefined,
            });
          }
          setSelected([]);
        },
        onError: (error) => toast.error("That didn't go through", { description: error.message }),
      }
    );
  };

  const changeStatus = (value: string) => {
    if (!value) return;
    setStatus(value as Status);
    setSelected([]);
  };

  return (
    <div className={styles.page}>
      <title>Approvals | Command Center</title>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Approvals</h1>
          <p className={styles.subtitle}>Approving a post schedules it to the live account in Zernio. Nothing else in the app posts.</p>
        </div>
        <Select value={brand} onValueChange={(value) => { setBrand(value); setSelected([]); }}>
          <SelectTrigger className={styles.brandSelect} aria-label="Brand">
            <SelectValue placeholder="All brands" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All brands</SelectItem>
            {options.data?.brands.map((option) => (
              <SelectItem key={option.slug} value={option.slug}>{option.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </header>

      <div className={styles.toolbar}>
        <ToggleGroup type="single" value={status} onValueChange={changeStatus} aria-label="Status">
          {TABS.map((tab) => (
            <ToggleGroupItem key={tab.value} value={tab.value}>
              {tab.label}
              {counts && counts[tab.value] > 0 ? <span className={styles.count}>{counts[tab.value]}</span> : null}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {status === "pending_approval" && selected.length > 0 && (
          <div className={styles.bulk}>
            <span className={styles.mono}>{selected.length} selected</span>
            <Button size="sm" variant="outline" onClick={() => { setReason(""); setRejectIds(selected); }}>
              <X className={styles.icon} /> Reject
            </Button>
            <Button size="sm" onClick={() => setApproveIds(selected)}>
              <Check className={styles.icon} /> Approve {selected.length}
            </Button>
          </div>
        )}
      </div>

      {list.error ? (
        <div className={styles.empty}>Couldn't load posts: {list.error.message}</div>
      ) : !list.data ? (
        <div className={styles.list}>
          {[0, 1, 2].map((i) => <Skeleton key={i} className={styles.skeleton} />)}
        </div>
      ) : drafts.length === 0 ? (
        <div className={styles.empty}>
          {status === "pending_approval" ? "Nothing is waiting for approval." : "Nothing here."}
        </div>
      ) : (
        <div className={`${styles.list} ${list.isFetching ? styles.refreshing : ""}`}>
          {status === "pending_approval" && (
            <label className={styles.selectAll}>
              <Checkbox
                checked={selected.length === drafts.length}
                onChange={(event) => setSelected(event.target.checked ? drafts.map((d) => d.id) : [])}
              />
              Select all {drafts.length}
            </label>
          )}
          {drafts.map((draft) => {
            const errors = draft.issues.filter((i) => i.severity === "error");
            const warnings = draft.issues.filter((i) => i.severity === "warning");
            return (
              <article key={draft.id} className={`${styles.card} ${errors.length > 0 ? styles.cardBlocked : ""}`}>
                <div className={styles.cardHead}>
                  {draft.status === "pending_approval" && (
                    <Checkbox
                      checked={selected.includes(draft.id)}
                      onChange={(event) =>
                        setSelected((current) => (event.target.checked ? [...current, draft.id] : current.filter((id) => id !== draft.id)))
                      }
                      aria-label="Select post"
                    />
                  )}
                  <span className={styles.chip} style={{ background: draft.brand.color }} />
                  <strong className={styles.brandName}>{draft.brand.name}</strong>
                  <span className={styles.when}><Clock className={styles.iconSm} />{when(draft)}</span>
                  <div className={styles.targets}>
                    {draft.targets.map((t) => (
                      <Badge key={t.accountId} variant="outline">{platformLabel(t.platform)}</Badge>
                    ))}
                  </div>
                </div>

                <div className={styles.body}>
                  <p className={styles.content}>{draft.content || <em className={styles.muted}>Media only</em>}</p>
                  {draft.mediaUrls.length > 0 && (
                    <div className={styles.media}>
                      {draft.mediaUrls.slice(0, 4).map((url) =>
                        /\.(mp4|mov|m4v|webm)(\?|#|$)/i.test(url) ? (
                          <span key={url} className={styles.video}>Video</span>
                        ) : (
                          <img key={url} src={url} alt="" className={styles.thumb} />
                        )
                      )}
                    </div>
                  )}
                </div>
                {draft.targets.some((t) => t.customContent) && (
                  <p className={styles.note}>Some accounts have their own caption. Edit to see them.</p>
                )}
                {draft.firstComment && <p className={styles.note}>First comment: {draft.firstComment}</p>}

                {(errors.length > 0 || warnings.length > 0 || draft.error || draft.rejectReason) && (
                  <ul className={styles.issues}>
                    {draft.error && <li className={styles.issueError}><AlertCircle className={styles.iconSm} />{draft.error}</li>}
                    {draft.rejectReason && <li className={styles.issueWarn}><X className={styles.iconSm} />Rejected: {draft.rejectReason}</li>}
                    {errors.map((issue, i) => (
                      <li key={`e${i}`} className={styles.issueError}><AlertCircle className={styles.iconSm} />{issue.platform !== "all" ? `${platformLabel(issue.platform)}: ` : ""}{issue.message}</li>
                    ))}
                    {warnings.map((issue, i) => (
                      <li key={`w${i}`} className={styles.issueWarn}><AlertTriangle className={styles.iconSm} />{issue.platform !== "all" ? `${platformLabel(issue.platform)}: ` : ""}{issue.message}</li>
                    ))}
                  </ul>
                )}

                <footer className={styles.cardFoot}>
                  <span className={styles.meta}>
                    {draft.source === "spreadsheet" ? `Spreadsheet${draft.batchLabel ? ` · ${draft.batchLabel}` : ""}` : "Composer"} · by {draft.createdByName ?? "someone"}
                    {draft.decidedByName ? ` · ${draft.status === "scheduled" ? "approved" : "decided"} by ${draft.decidedByName}` : ""}
                  </span>
                  <div className={styles.actions}>
                    {draft.status !== "scheduled" && (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => runDecision([draft.id], "cancel")} disabled={decide.isPending}>
                          <Trash2 className={styles.icon} /> Cancel
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setEditing(draft)}>
                          <Pencil className={styles.icon} /> Edit
                        </Button>
                      </>
                    )}
                    {draft.status === "pending_approval" && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => { setReason(""); setRejectIds([draft.id]); }}>
                          <X className={styles.icon} /> Reject
                        </Button>
                        <Button size="sm" onClick={() => setApproveIds([draft.id])} disabled={errors.length > 0}>
                          <Check className={styles.icon} /> Approve
                        </Button>
                      </>
                    )}
                    {draft.status === "scheduled" && <span className={styles.meta}>Scheduled in Zernio{draft.zernioPostId ? ` · ${draft.zernioPostId}` : ""}</span>}
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={approveIds !== null} onOpenChange={(open) => !open && setApproveIds(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve and schedule {toApprove.length} post{toApprove.length === 1 ? "" : "s"}?</DialogTitle>
            <DialogDescription>
              {toApprove.length === 1 ? "It" : "They"} will be scheduled to these live accounts in Zernio and will publish at the times shown.
            </DialogDescription>
          </DialogHeader>
          <ul className={styles.confirmList}>
            {toApprove.map((draft) => (
              <li key={draft.id}>
                <span className={styles.chip} style={{ background: draft.brand.color }} />
                <strong>{draft.brand.name}</strong>
                <span>{draft.targets.map((t) => `${platformLabel(t.platform)}${t.username ? ` (${t.username})` : ""}`).join(", ")}</span>
                <span className={styles.mono}>{when(draft)}</span>
              </li>
            ))}
          </ul>
          {toApprove.some((d) => d.issues.some((i) => i.severity === "error")) && (
            <p className={styles.issueError}>Posts with problems will be skipped until they're fixed.</p>
          )}
          {toApprove.some((d) => d.issues.some((i) => i.severity === "warning")) && (
            <p className={styles.issueWarn}>Some posts have notes to review (copy rules or platform hints).</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveIds(null)}>Not yet</Button>
            <Button
              onClick={() => {
                if (approveIds) runDecision(approveIds, "approve");
                setApproveIds(null);
              }}
              disabled={decide.isPending}
            >
              <Check className={styles.icon} /> Approve and schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectIds !== null} onOpenChange={(open) => !open && setRejectIds(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {rejectIds?.length ?? 0} post{rejectIds?.length === 1 ? "" : "s"}</DialogTitle>
            <DialogDescription>Say what needs to change. The author sees it on the post.</DialogDescription>
          </DialogHeader>
          <Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason (optional)" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectIds(null)}>Back</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (rejectIds) runDecision(rejectIds, "reject", reason.trim() || null);
                setRejectIds(null);
              }}
            >
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className={styles.editDialog}>
          <DialogHeader>
            <DialogTitle>Edit post</DialogTitle>
            <DialogDescription>Saving re-checks it. Submit sends it back to Waiting.</DialogDescription>
          </DialogHeader>
          {editing && options.data && (
            <DraftEditor key={editing.id} brands={options.data.brands} initial={editing} onDone={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}