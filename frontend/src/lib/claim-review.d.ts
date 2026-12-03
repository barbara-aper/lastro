import type { TimelineEvent } from "./timeline.js";

export function buildClaimReview(input: {
  canonicalUrl: string;
  contentHash: string;
  claimCase: string;
  chainId: number | bigint;
  events: TimelineEvent[];
}): Record<string, any> | null;
