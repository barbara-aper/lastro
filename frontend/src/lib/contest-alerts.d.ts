import type { BaseContract, Provider } from "ethers";
import type { LiveFeedEvent } from "./live-feed.js";

export interface ContestAlert {
  id: string;
  type: "author" | "panel";
  claimCase: string;
  contentHash: string;
  contestant: string;
}

export function getContestAlert(input: {
  hub: BaseContract;
  provider: Provider;
  account: string;
  event: LiveFeedEvent;
}): Promise<ContestAlert | null>;
