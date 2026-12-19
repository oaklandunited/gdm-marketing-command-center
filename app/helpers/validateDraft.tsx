// Backend only. Validates a draft with Zernio and Gregg's copy rules.
import { zernioApi } from "./zernioApi";
import { zernioPostBody, type DraftTarget } from "./zernioPostBody";
import { copyRules } from "./copyRules";

export type DraftIssue = {
  severity: "error" | "warning";
  platform: string;
  message: string;
};

type ValidationResponse = {
  valid: boolean;
  issues: { severity: "error" | "warning"; platform: string; code: string | null; message: string }[];
};

export async function validateDraft(input: {
  profileId: string;
  brandType: "own" | "client";
  content: string;
  targets: DraftTarget[];
  mediaUrls: string[];
  firstComment: string | null;
  scheduledFor: Date | null;
  useQueue: boolean;
}): Promise<DraftIssue[]> {
  const issues: DraftIssue[] = [];
  if (input.targets.length === 0) {
    issues.push({ severity: "error", platform: "all", message: "Pick at least one account to post to." });
  }
  if (!input.useQueue && !input.scheduledFor) {
    issues.push({ severity: "error", platform: "all", message: "Set a date and time, or use the next queue slot." });
  } else if (!input.useQueue && input.scheduledFor && input.scheduledFor.getTime() < Date.now() + 5 * 60_000) {
    issues.push({ severity: "error", platform: "all", message: "The scheduled time has passed. Pick a time at least 5 minutes ahead." });
  }
  const allTexts = [input.content, ...input.targets.map((t) => t.customContent ?? ""), input.firstComment ?? ""].join("\n");
  for (const warning of copyRules(allTexts, input.brandType)) {
    issues.push({ severity: "warning", platform: "all", message: warning });
  }

  if (input.targets.length > 0) {
    try {
      const body = zernioPostBody({ ...input, draftId: null, scheduledFor: input.useQueue ? null : input.scheduledFor });
      const result = await zernioApi.post<ValidationResponse>("/posts/validations", body);
      for (const issue of result.issues ?? []) {
        issues.push({ severity: issue.severity, platform: issue.platform, message: issue.message });
      }
    } catch (error) {
      issues.push({
        severity: "warning",
        platform: "all",
        message: `Zernio couldn't check this post: ${error instanceof Error ? error.message : String(error)}`.slice(0, 400),
      });
    }
  }
  return issues;
}