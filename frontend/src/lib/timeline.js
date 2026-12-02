const MAX_BLOCK_RANGE = 50_000;
const MAX_CONCURRENT_RANGES = 4;

async function queryFiltersInRanges(contract, filters, fromBlock, toBlock) {
  const ranges = [];
  for (let start = fromBlock; start <= toBlock; start += MAX_BLOCK_RANGE) {
    ranges.push([start, Math.min(start + MAX_BLOCK_RANGE - 1, toBlock)]);
  }

  const results = filters.map(() => []);
  const queries = filters.flatMap((filter, filterIndex) =>
    ranges.map(([start, end]) => ({ filter, filterIndex, start, end })),
  );
  let nextQuery = 0;
  const workers = Array.from(
    { length: Math.min(MAX_CONCURRENT_RANGES, queries.length) },
    async () => {
      while (nextQuery < queries.length) {
        const index = nextQuery++;
        const { filter, filterIndex, start, end } = queries[index];
        results[filterIndex].push(...(await contract.queryFilter(filter, start, end)));
      }
    },
  );
  await Promise.all(workers);
  return results;
}

export async function fetchTimelineEvents({ hub, claim, provider, contentHash, deploymentBlock }) {
  const latestBlock = await provider.getBlockNumber();
  const [submittedEvents] = await queryFiltersInRanges(
    hub,
    [hub.filters.ClaimSubmitted(contentHash)],
    deploymentBlock,
    latestBlock,
  );
  if (submittedEvents.length === 0) return [];

  const caseStartBlock = Math.min(...submittedEvents.map((event) => event.blockNumber));
  const eventGroups = await queryFiltersInRanges(
    claim,
    [
      claim.filters.VerdictPublished(contentHash),
      claim.filters.VerdictContested(contentHash),
      claim.filters.PanelJoined(contentHash),
      claim.filters.ReviewVoteCast(contentHash),
      claim.filters.CaseFinalized(contentHash),
      claim.filters.StakeSettled(contentHash),
    ],
    caseStartBlock,
    latestBlock,
  );
  const logs = [...submittedEvents, ...eventGroups.flat()].sort(
    (a, b) => a.blockNumber - b.blockNumber || a.index - b.index,
  );
  const timestamps = new Map();

  await Promise.all(
    [...new Set(logs.map((log) => log.blockNumber))].map(async (blockNumber) => {
      const block = await provider.getBlock(blockNumber);
      if (!block) throw new Error(`Não foi possível carregar o bloco ${blockNumber} da linha do tempo.`);
      timestamps.set(blockNumber, block.timestamp);
    }),
  );

  return logs.map((log) => ({
    name: log.fragment.name,
    args: log.args,
    blockNumber: log.blockNumber,
    logIndex: log.index,
    transactionHash: log.transactionHash,
    timestamp: timestamps.get(log.blockNumber),
  }));
}
