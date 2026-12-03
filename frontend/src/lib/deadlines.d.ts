export const CONTEST_CLOSED: string;
export const REVIEW_CLOSED: string;

export function closedDeadlines(input: {
  state: number;
  contestationEndsAt: number | bigint;
  reviewDeadline: number | bigint;
  now: number | bigint;
}): { contest: boolean; review: boolean };
