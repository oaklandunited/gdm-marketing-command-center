import { useState } from "react";
import { Download, FileSpreadsheet, Send } from "lucide-react";
import { Button } from "./Button";
import { Input } from "./Input";
import { FileDropzone } from "./FileDropzone";
import { parseCsv } from "../helpers/parseCsv";
import { easternToIso } from "../helpers/easternToIso";
import { platformLabel } from "../helpers/platformLabel";
import { useDraftMutations } from "../helpers/useDraftMutations";
import { toast } from "../helpers/toast";
import type { OutputType as ComposerOptions } from "../endpoints/composer/options_GET.schema";
import type { InputType as CreateInput } from "../endpoints/drafts/create_POST.schema";
import styles from "./SpreadsheetImport.module.css";

type DraftInput = CreateInput["drafts"][number];
type Row = {
  line: number;
  brandName: string;
  platforms: string[];
  when: string;
  text: string;
  draft: DraftInput | null;
  problem: string | null;
};

const TEMPLATE = [
  "brand,platforms,date,time,content,media_urls,first_comment,queue",
  '"Tech Palm Beaches","linkedin,facebook",2027-01-12,8:15 AM,"Most small firms don\'t need a custom AI agent first. They need one hour a week back. Call Tech Palm Beaches at (561) 260-5120.",,"Book an AI Opportunity Audit: https://techpalmbeaches.com",no',
  '"The Silver Gap",instagram,,,"Thirty years of judgment is the part AI can\'t fake. Here\'s how to keep it in charge.",https://example.com/tile.png,,yes',
].join("\n");

const ALIASES: Record<string, string> = {
  x: "twitter",
  "google business": "googlebusiness",
  gbp: "googlebusiness",
  google: "googlebusiness",
  fb: "facebook",
  ig: "instagram",
  li: "linkedin",
};

function parseDate(value: string): string | null {
  const v = value.trim();
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}

function parseTime(value: string): string | null {
  const m = value.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const meridiem = m[3]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function SpreadsheetImport({ brands, className }: { brands: ComposerOptions["brands"]; className?: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [fileName, setFileName] = useState("");
  const [batchLabel, setBatchLabel] = useState("");
  const { create } = useDraftMutations();

  const readFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const grid = parseCsv(await file.text());
    if (grid.length < 2) {
      toast.error("That file has no rows under the header.");
      return;
    }
    const header = grid[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
    const col = (name: string) => header.indexOf(name);
    if (col("brand") < 0 || col("content") < 0) {
      toast.error('The header needs at least "brand" and "content" columns. Download the template to see the format.');
      return;
    }
    const get = (cells: string[], name: string) => (col(name) >= 0 ? (cells[col(name)] ?? "").trim() : "");

    const parsed: Row[] = grid.slice(1, 201).map((cells, index) => {
      const line = index + 2;
      const brandValue = get(cells, "brand");
      const brand = brands.find(
        (b) => b.slug === brandValue.toLowerCase() || b.name.toLowerCase() === brandValue.toLowerCase()
      );
      const platformList = get(cells, "platforms")
        .split(/[,;|]/)
        .map((p) => p.trim().toLowerCase())
        .filter(Boolean)
        .map((p) => ALIASES[p] ?? p);
      const text = get(cells, "content");
      const queue = /^(y|yes|true|1)$/i.test(get(cells, "queue"));
      const dateText = get(cells, "date");
      const timeText = get(cells, "time");
      const base = {
        line,
        brandName: brand?.name ?? brandValue,
        platforms: platformList,
        text,
        when: queue ? "Next queue slot" : `${dateText} ${timeText}`.trim(),
      };
      const fail = (problem: string): Row => ({ ...base, draft: null, problem });

      if (!brand) return fail(`Unknown brand "${brandValue}"`);
      if (brand.accounts.length === 0) return fail(`${brand.name} has no connected posting accounts`);
      const accounts =
        platformList.length === 0 ? brand.accounts : brand.accounts.filter((a) => platformList.includes(a.platform));
      const missing = platformList.filter((p) => !brand.accounts.some((a) => a.platform === p));
      if (missing.length > 0) return fail(`${brand.name} has no ${missing.map(platformLabel).join(", ")} account`);
      const mediaUrls = get(cells, "media_urls").split(/[\s|]+/).filter(Boolean);
      if (mediaUrls.some((u) => !/^https:\/\//i.test(u))) return fail("Media links must start with https://");
      if (!text && mediaUrls.length === 0) return fail("No content or media");

      let scheduledFor: Date | null = null;
      if (!queue) {
        const date = parseDate(dateText);
        const time = parseTime(timeText);
        if (!date || !time) return fail("Needs a date (2027-01-12 or 1/12/2027) and a time (8:15 AM), or queue = yes");
        scheduledFor = easternToIso(date, time);
        if (scheduledFor.getTime() < Date.now()) return fail("That time has already passed");
      }
      return {
        ...base,
        platforms: [...new Set(accounts.map((a) => a.platform))],
        problem: null,
        draft: {
          brandSlug: brand.slug,
          accountIds: accounts.map((a) => a.accountId),
          content: text,
          customContent: [],
          mediaUrls,
          firstComment: get(cells, "first_comment") || null,
          scheduledFor,
          useQueue: queue,
        },
      };
    });
    setRows(parsed);
    setFileName(file.name);
    setBatchLabel(file.name.replace(/\.csv$/i, ""));
  };

  const ready = rows.filter((row) => row.draft);
  const submit = () => {
    create.mutate(
      {
        drafts: ready.map((row) => row.draft as DraftInput),
        submit: true,
        source: "spreadsheet",
        batchLabel: batchLabel || fileName || null,
      },
      {
        onSuccess: (result) => {
          const withErrors = result.created.filter((c) => c.errors > 0).length;
          toast.success(`${result.created.length} posts sent for approval`, {
            description: withErrors > 0 ? `${withErrors} need fixes before they can be approved` : undefined,
          });
          setRows([]);
          setFileName("");
        },
        onError: (error) => toast.error("Import failed", { description: error.message }),
      }
    );
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "command-center-posts-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={`${styles.wrap} ${className ?? ""}`}>
      <div className={styles.intro}>
        <div>
          <h2 className={styles.title}>Import a spreadsheet</h2>
          <p className={styles.text}>
            One row per post: brand, platforms, date, time (Eastern), content, media_urls, first_comment, queue. Save it from
            Excel or Google Sheets as CSV. Up to 200 rows; every post goes to Approvals.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={downloadTemplate}>
          <Download className={styles.icon} />
          Template
        </Button>
      </div>

      <FileDropzone
        accept=".csv"
        maxFiles={1}
        onFilesSelected={readFile}
        icon={<FileSpreadsheet size={36} />}
        title="Drop a CSV here or click to choose"
      />

      {rows.length > 0 && (
        <>
          <div className={styles.summary}>
            <span>
              <strong>{ready.length}</strong> ready · <strong>{rows.length - ready.length}</strong> with problems · from{" "}
              {fileName}
            </span>
            <div className={styles.batch}>
              <Input
                value={batchLabel}
                onChange={(event) => setBatchLabel(event.target.value)}
                placeholder="Batch name"
                aria-label="Batch name"
              />
              <Button onClick={submit} disabled={ready.length === 0 || create.isPending}>
                <Send className={styles.icon} />
                {create.isPending ? "Sending" : `Send ${ready.length} for approval`}
              </Button>
            </div>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Brand</th>
                  <th>Platforms</th>
                  <th>When</th>
                  <th>Caption</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.line} className={row.problem ? styles.bad : ""}>
                    <td className={styles.mono}>{row.line}</td>
                    <td>{row.brandName}</td>
                    <td>{row.platforms.map(platformLabel).join(", ") || "All"}</td>
                    <td className={styles.mono}>{row.when || "–"}</td>
                    <td className={styles.caption}>{row.text.split("\n")[0]}</td>
                    <td>
                      {row.problem ? (
                        <span className={styles.problem}>{row.problem}</span>
                      ) : (
                        <span className={styles.ok}>Ready</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
