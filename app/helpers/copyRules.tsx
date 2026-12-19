// Shared (frontend and backend). Gregg's copy rules for his own brands.
// Returns human-readable warnings; never blocks on its own.
export function copyRules(text: string, brandType: "own" | "client"): string[] {
  if (brandType !== "own") return [];
  const warnings: string[] = [];
  if (text.includes("\u2014")) warnings.push("Contains an em dash. Gregg's brands don't use them.");
  if (/\b(attorney|lawyer)s?\b/i.test(text)) {
    warnings.push('Mentions "attorney" or "lawyer". Never describe Gregg as one; use "30 years in technology and the legal field".');
  }
  if (/\bguarantee(d|s)?\b|\bpromise(d|s)?\b/i.test(text)) {
    warnings.push("Sounds like a promised result. Gregg's brands make no guarantees.");
  }
  return warnings;
}