import type { BaseContract, Provider } from "ethers";

export interface LiveFeedEvent {
  id: string;
  name: "ClaimSubmitted" | "VerdictPublished" | "VerdictContested";
  contentHash: string;
  claimCase?: string;
  author?: string;
  agency?: string;
  contestant?: string;
  snapshotCid?: string;
  reportCid?: string;
  justificationCid?: string;
  stake?: bigint;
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
