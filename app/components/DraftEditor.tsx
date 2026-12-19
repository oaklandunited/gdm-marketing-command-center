import { useMemo, useState } from "react";
import { CalendarIcon, AlertTriangle, ImageIcon, Send, Save } from "lucide-react";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import { Switch } from "./Switch";
import { Calendar } from "./Calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./Select";
import { copyRules } from "../helpers/copyRules";
import { platformLabel } from "../helpers/platformLabel";
import { platformLimits } from "../helpers/platformLimits";
import { easternToIso } from "../helpers/easternToIso";
import { easternParts } from "../helpers/easternParts";
import { useDraftMutations } from "../helpers/useDraftMutations";
import { toast } from "../helpers/toast";
import type { OutputType as ComposerOptions } from "../endpoints/composer/options_GET.schema";
import type { DraftItem } from "../endpoints/drafts/list_GET.schema";
import styles from "./DraftEditor.module.css";

type Props = {
  brands: ComposerOptions["brands"];
  initial?: DraftItem;
  onDone?: () => void;
  className?: string;
};

const toDayString = (day: Date) =>
  `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
const fromDayString = (value: string) => {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export function DraftEditor({ brands, initial, onDone, className }: Props) {
  const postable = brands.filter((brand) => brand.accounts.length > 0);
  const startParts = initial?.scheduledFor ? easternParts(new Date(initial.scheduledFor)) : null;
  const tomorrow = new Date(Date.now() + 86_400_000);

  const [brandSlug, setBrandSlug] = useState(initial?.brand.slug ?? postable[0]?.slug ?? "");
  const [accountIds, setAccountIds] = useState<string[]>(initial?.targets.map((t) => t.accountId) ?? []);
  const [content, setContent] = useState(initial?.content ?? "");
  const [custom, setCustom] = useState<Record<string, string>>(
    Object.fromEntries((initial?.targets ?? []).filter((t) => t.customContent).map((t) => [t.accountId, t.customContent as string]))
  );
  const [perAccount, setPerAccount] = useState(Object.keys(custom).length > 0);
  const [mediaText, setMediaText] = useState((initial?.mediaUrls ?? []).join("\n"));
  const [firstComment, setFirstComment] = useState(initial?.firstComment ?? "");
  const [useQueue, setUseQueue] = useState(initial?.useQueue ?? false);
  const [day, setDay] = useState(startParts?.date ?? toDayString(tomorrow));
  const [time, setTime] = useState(startParts?.time ?? "09:20");
  const { create, update } = useDraftMutations();
  const saving = create.isPending || update.isPending;

  const brand = brands.find((b) => b.slug === brandSlug);
  const selected = (brand?.accounts ?? []).filter((a) => accountIds.includes(a.accountId));
  const mediaUrls = mediaText.split(/\s+/).map((u) => u.trim()).filter(Boolean);
  const badMedia = mediaUrls.filter((u) => !/^https:\/\//i.test(u));

  const warnings = useMemo(
    () => (brand ? copyRules([content, ...Object.values(custom), firstComment].join("\n"), brand.type) : []),
    [brand, content, custom, firstComment]
  );

  const counters = selected.map((account) => {
    const text = (perAccount && custom[account.accountId]?.trim()) || content;
    const limit = platformLimits[account.platform];
    return { account, length: text.length, limit, over: limit !== undefined && text.length > limit };
  });

  const changeBrand = (slug: string) => {
    setBrandSlug(slug);
    setAccountIds([]);
    setCustom({});
  };
  const toggleAccount = (id: string, on: boolean) =>
    setAccountIds((current) => (on ? [...new Set([...current, id])] : current.filter((x) => x !== id)));

  const save = (submit: boolean) => {
    if (!brand) return;
    if (badMedia.length > 0) {
      toast.error("Media links must start with https://");
      return;
    }
    const draft = {
      brandSlug,
      accountIds,
      content,
      customContent: perAccount
        ? selected.filter((a) => custom[a.accountId]?.trim()).map((a) => ({ accountId: a.accountId, content: custom[a.accountId] }))
        : [],
      mediaUrls,
      firstComment: firstComment.trim() || null,
      scheduledFor: useQueue ? null : easternToIso(day, time),
      useQueue,
    };
    const onSuccess = (result: { errors: number; warnings: number }) => {
      const note =
        result.errors > 0
          ? `${result.errors} problem${result.errors === 1 ? "" : "s"} to fix before it can be approved`
          : result.warnings > 0
            ? `${result.warnings} note${result.warnings === 1 ? "" : "s"} to review`
            : undefined;
      toast.success(submit ? "Sent for approval" : "Saved as draft", { description: note });
      if (!initial) {
        setContent("");
        setCustom({});
        setMediaText("");
        setFirstComment("");
      }
      onDone?.();
    };
    const onError = (error: Error) => toast.error("Couldn't save", { description: error.message });
    if (initial) {
      update.mutate({ ...draft, id: initial.id, submit }, { onSuccess, onError });
    } else {
      create.mutate(
        { drafts: [draft], submit, source: "composer", batchLabel: null },
        { onSuccess: (result) => onSuccess(result.created[0]), onError }
      );
    }
  };

  if (postable.length === 0) {
    return (
      <div className={styles.emptyState}>
        No brand has a connected posting account yet. Connect accounts to a brand's Zernio profile, then press Sync now on the Overview.
      </div>
    );
  }

  const previewText = (selected[0] && perAccount && custom[selected[0].accountId]?.trim()) || content;

  return (
    <div className={`${styles.editor} ${className ?? ""}`}>
      <div className={styles.form}>
        <div className={styles.field}>
          <label className={styles.label}>Brand</label>
          <Select value={brandSlug} onValueChange={changeBrand}>
            <SelectTrigger aria-label="Brand">
              <SelectValue placeholder="Pick a brand" />
            </SelectTrigger>
            <SelectContent>
              {postable.map((option) => (
                <SelectItem key={option.slug} value={option.slug}>
                  {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className={styles.field}>
          <span className={styles.label}>Post to</span>
          <div className={styles.accounts}>
            {(brand?.accounts ?? []).map((account) => (
              <label key={account.accountId} className={styles.account}>
                <Checkbox
                  checked={accountIds.includes(account.accountId)}
                  onChange={(event) => toggleAccount(account.accountId, event.target.checked)}
                />
                <span className={styles.accountPlatform}>{platformLabel(account.platform)}</span>
                <span className={styles.accountName}>{account.username ?? ""}</span>
              </label>
            ))}
          </div>
        </div>

        <div className={styles.field}>
          <div className={styles.labelRow}>
            <label className={styles.label} htmlFor="draft-content">Caption</label>
            <div className={styles.counters}>
              {counters.map(({ account, length, limit, over }) => (
                <span key={account.accountId} className={`${styles.counter} ${over ? styles.counterOver : ""}`}>
                  {platformLabel(account.platform)} {length}
                  {limit ? `/${limit}` : ""}
                </span>
              ))}
            </div>
          </div>
          <Textarea
            id="draft-content"
            rows={7}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Write the post. One idea, one call to action."
          />
        </div>

        {selected.length > 1 && (
          <div className={styles.field}>
            <label className={styles.switchRow}>
              <Switch checked={perAccount} onCheckedChange={setPerAccount} />
              Different text per account
            </label>
            {perAccount &&
              selected.map((account) => (
                <div key={account.accountId} className={styles.customBlock}>
                  <span className={styles.subLabel}>
                    {platformLabel(account.platform)} {account.username ? `· ${account.username}` : ""}
                  </span>
                  <Textarea
                    rows={4}
                    value={custom[account.accountId] ?? ""}
                    placeholder="Leave empty to use the main caption"
                    onChange={(event) => setCustom((c) => ({ ...c, [account.accountId]: event.target.value }))}
                  />
                </div>
              ))}
          </div>
        )}

        <div className={styles.field}>
          <label className={styles.label} htmlFor="draft-media">Media links</label>
          <Textarea
            id="draft-media"
            rows={2}
            value={mediaText}
            onChange={(event) => setMediaText(event.target.value)}
            placeholder="https://… one per line (images or video). Instagram, TikTok and YouTube need media."
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="draft-comment">First comment</label>
          <Input
            id="draft-comment"
            value={firstComment}
            onChange={(event) => setFirstComment(event.target.value)}
            placeholder="Optional. Posted on Facebook and Instagram; good for links."
          />
        </div>

        <div className={styles.field}>
          <span className={styles.label}>When</span>
          <label className={styles.switchRow}>
            <Switch checked={useQueue} onCheckedChange={setUseQueue} />
            Next open slot in the brand's Zernio queue
          </label>
          {!useQueue && (
            <div className={styles.when}>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={styles.dateButton}>
                    <CalendarIcon className={styles.icon} />
                    {new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(fromDayString(day))}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" removeBackgroundAndPadding>
                  <Calendar
                    mode="single"
                    selected={fromDayString(day)}
                    onSelect={(value: Date | undefined) => value && setDay(toDayString(value))}
                    disabled={{ before: new Date() }}
                  />
                </PopoverContent>
              </Popover>
              <Input type="time" value={time} onChange={(event) => setTime(event.target.value)} className={styles.time} aria-label="Time" />
              <span className={styles.tz}>Eastern</span>
            </div>
          )}
        </div>

        {warnings.length > 0 && (
          <ul className={styles.warnings}>
            {warnings.map((warning) => (
              <li key={warning}>
                <AlertTriangle className={styles.icon} />
                {warning}
              </li>
            ))}
          </ul>
        )}

        <div className={styles.actions}>
          <Button variant="outline" onClick={() => save(false)} disabled={saving || !brand}>
            <Save className={styles.icon} />
            Save draft
          </Button>
          <Button onClick={() => save(true)} disabled={saving || !brand || accountIds.length === 0}>
            <Send className={styles.icon} />
            {saving ? "Saving" : "Submit for approval"}
          </Button>
        </div>
        <p className={styles.footnote}>Nothing goes to a platform until someone approves it in Approvals.</p>
      </div>

      <aside className={styles.preview} aria-label="Preview">
        <div className={styles.previewHead}>
          <span className={styles.chip} style={{ background: brand?.color }} />
          <strong>{brand?.name}</strong>
          <span className={styles.previewMeta}>
            {selected.length > 0 ? selected.map((a) => platformLabel(a.platform)).join(", ") : "No accounts picked"}
          </span>
        </div>
        <div className={styles.previewBody}>{previewText || <span className={styles.placeholder}>Your caption shows here.</span>}</div>
        {mediaUrls.length > 0 && (
          <div className={styles.mediaGrid}>
            {mediaUrls.slice(0, 4).map((url) =>
              /\.(mp4|mov|m4v|webm)(\?|#|$)/i.test(url) ? (
                <div key={url} className={styles.mediaVideo}>Video</div>
              ) : (
                <img key={url} src={url} alt="" className={styles.mediaImg} />
              )
            )}
          </div>
        )}
        {mediaUrls.length === 0 && (
          <div className={styles.noMedia}>
            <ImageIcon className={styles.icon} /> No media
          </div>
        )}
        {firstComment.trim() && <div className={styles.previewComment}>First comment: {firstComment}</div>}
      </aside>
    </div>
  );
}