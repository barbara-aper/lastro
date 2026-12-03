import type { BaseContract, Provider, Result } from "ethers";

export interface TimelineEvent {
  name: string;
  args: Result;
  blockNumber: number;
  logIndex: number;
  transactionHash: string;
  timestamp: number;
}

export function fetchTimelineEvents(input: {
  hub: BaseContract;
  claim: BaseContract;
  provider: Provider;
  contentHash: string;
  deploymentBlock: number;
}): Promise<TimelineEvent[]>;
