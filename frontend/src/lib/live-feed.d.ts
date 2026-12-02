import type { BaseContract, Provider } from "ethers";

export interface LiveFeedEvent {
  id: string;
  name: "ClaimSubmitted" | "VerdictPublished";
  contentHash: string;
  claimCase?: string;
  author?: string;
  agency?: string;
  snapshotCid?: string;
  reportCid?: string;
  verdict?: number;
  blockNumber: number;
  logIndex: number;
  transactionHash: string;
}

export function subscribeLiveFeed(input: {
  hub: BaseContract;
  provider: Provider;
  onEvent: (event: LiveFeedEvent) => void;
  onReady: () => void;
  onError: (error: unknown) => void;
}): () => Promise<void>;
