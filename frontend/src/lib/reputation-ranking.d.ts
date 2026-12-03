import type { BaseContract } from "ethers";

export interface RankedAgency {
  address: string;
  accredited: boolean;
  accreditedAt: bigint;
  reputation: bigint;
  verdictsPublished: bigint;
  verdictsUpheld: bigint;
  verdictsReverted: bigint;
  reviewsDone: bigint;
  reviewsWithMajority: bigint;
}

export function loadAgencyRanking(hub: BaseContract): Promise<RankedAgency[]>;

export function subscribeReputationRanking(input: {
  hub: BaseContract;
  onUpdate: (agencies: RankedAgency[]) => void;
  onReady: () => void;
  onError: (error: unknown) => void;
}): () => Promise<void>;
