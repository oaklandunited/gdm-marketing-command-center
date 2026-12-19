const LABELS: Record<string, string> = {
  facebook: "Facebook", instagram: "Instagram", linkedin: "LinkedIn", twitter: "X", tiktok: "TikTok",
  youtube: "YouTube", threads: "Threads", pinterest: "Pinterest", bluesky: "Bluesky",
  googlebusiness: "Google Business", snapchat: "Snapchat", metaads: "Meta Ads", googleads: "Google Ads",
  linkedinads: "LinkedIn Ads", tiktokads: "TikTok Ads", microsoftads: "Microsoft Ads", googleanalytics: "Google Analytics",
};

export function platformLabel(platform: string) {
  return LABELS[platform] ?? platform;
}