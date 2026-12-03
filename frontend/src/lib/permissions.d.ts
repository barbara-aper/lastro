export type CaseAction = { show: boolean; enabled: boolean; reason: string };

export function caseActions(input: {
  state: number;
  account: string;
  author: string;
  contestant: string;
  panel: readonly string[];
  votes: readonly (number | bigint)[];
  panelSize: number | bigint;
  accredited: boolean;
  closed: { contest: boolean; review: boolean };
  canFinalize: boolean;
  credits: bigint;
}): Record<"publish" | "contest" | "joinPanel" | "vote" | "finalize" | "withdraw", CaseAction>;

export function nextStep(input: {
  state: number;
  panel: readonly string[];
  panelSize: number | bigint;
  votesCast: number | bigint;
  minVotes: number | bigint;
  canFinalize: boolean;
}): string;
