// Backend only. Builds the Zernio API v2 post body (createPost / validatePost) from a draft.
export type DraftTarget = {
  accountId: string;
  platform: string;
  username: string | null;
  customContent: string | null;
};

const FIRST_COMMENT_PLATFORMS = new Set(["instagram", "facebook"]);

// profileId is not sent: Zernio v2 uses it only for platform-less drafts and rejects it
// alongside platforms. The accounts themselves carry the profile.
export function zernioPostBody(input: {
  draftId: number | null;
  profileId: string;
  content: string;
  targets: DraftTarget[];
  mediaUrls: string[];
  firstComment: string | null;
  scheduledFor: Date | null;
  useQueue: boolean;
}) {
  const body: Record<string, unknown> = {
    content: input.content,
    timezone: "America/New_York",
    platforms: input.targets.map((target) => {
      const destination: Record<string, unknown> = { platform: target.platform, accountId: target.accountId };
      if (target.customContent) destination.customContent = target.customContent;
      if (input.firstComment && FIRST_COMMENT_PLATFORMS.has(target.platform)) {
        destination.platformOptions = { firstComment: input.firstComment };
      }
      return destination;
    }),
  };
  if (input.mediaUrls.length > 0) {
    body.mediaItems = input.mediaUrls.map((url) => ({
      type: /\.(mp4|mov|m4v|webm|mpeg)(\?|#|$)/i.test(url) ? "video" : "image",
      url,
    }));
  }
  if (input.useQueue) {
    body.queuedFromProfile = input.profileId;
  } else if (input.scheduledFor) {
    body.scheduledFor = input.scheduledFor.toISOString();
  }
  if (input.draftId != null) body.externalId = `gdm-draft-${input.draftId}`;
  return body;
}