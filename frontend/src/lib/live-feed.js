import { caseContract } from "./chain.js";

export function subscribeLiveFeed({ hub, provider, onEvent, onReady, onError }) {
  let stopped = false;
  let hubSubscribed = false;
  const caseSubscriptions = new Map();
  const hubFilter = hub.filters.ClaimSubmitted();

  const removeHubListener = async () => {
    if (!hubSubscribed) return;
    hubSubscribed = false;
    await hub.off(hubFilter, onClaimSubmitted);
  };

  const removeCaseListener = async (subscription) => {
    await Promise.all(
      subscription.listeners.map(async ({ filter, listener }, index) => {
        if (!subscription.subscribed[index]) return;
        subscription.subscribed[index] = false;
        await subscription.claim.off(filter, listener);
      }),
    );
  };

  const subscribeToCase = (address) => {
    if (stopped) return Promise.resolve();

    const key = address.toLowerCase();
    const existing = caseSubscriptions.get(key);
    if (existing) return existing.ready;

    const claim = caseContract(address, provider);
    const listeners = [
      {
        filter: claim.filters.VerdictPublished(),
        listener: (payload) => {
          const [contentHash, agency, verdict, reportCid] = payload.args;
          const event = payload.log;
          onEvent({
            id: `${event.transactionHash}-${event.index}`,
            name: "VerdictPublished",
            contentHash,
            agency,
            verdict: Number(verdict),
            reportCid,
            claimCase: address,
            blockNumber: event.blockNumber,
            logIndex: event.index,
            transactionHash: event.transactionHash,
          });
        },
      },
      {
        filter: claim.filters.VerdictContested(),
        listener: (payload) => {
          const [contentHash, contestant, stake, justificationCid] = payload.args;
          const event = payload.log;
          onEvent({
            id: `${event.transactionHash}-${event.index}`,
            name: "VerdictContested",
            contentHash,
            claimCase: address,
            contestant,
            stake,
            justificationCid,
            blockNumber: event.blockNumber,
            logIndex: event.index,
            transactionHash: event.transactionHash,
          });
        },
      },
    ];
    const subscription = { claim, listeners, subscribed: [false, false], ready: null };
    caseSubscriptions.set(key, subscription);
    subscription.ready = (async () => {
      try {
        for (const [index, item] of listeners.entries()) {
          if (stopped) break;
          await claim.on(item.filter, item.listener);
          subscription.subscribed[index] = true;
        }
        if (stopped) await removeCaseListener(subscription);
      } catch (error) {
        await removeCaseListener(subscription);
        caseSubscriptions.delete(key);
        throw error;
      }
    })();
    return subscription.ready;
  };

  function onClaimSubmitted(payload) {
    if (stopped) return;
    const [contentHash, claimCase, author, snapshotCid] = payload.args;
    const event = payload.log;
    subscribeToCase(claimCase)
      .then(() => {
        if (stopped) return;
        onEvent({
          id: `${event.transactionHash}-${event.index}`,
          name: "ClaimSubmitted",
          contentHash,
          claimCase,
          author,
          snapshotCid,
          blockNumber: event.blockNumber,
          logIndex: event.index,
          transactionHash: event.transactionHash,
        });
      })
      .catch(onError);
  }

  const hubReady = Promise.resolve()
    .then(() => hub.on(hubFilter, onClaimSubmitted))
    .then(async () => {
      hubSubscribed = true;
      if (stopped) await removeHubListener();
    });

  const setup = async () => {
    await hubReady;
    if (stopped) return;
    const count = await hub.casesCount();
    const addresses = await hub.listCases(0n, count);
    await Promise.all(addresses.map(subscribeToCase));
    if (!stopped) onReady();
  };
  setup().catch((error) => {
    if (!stopped) onError(error);
  });

  return async () => {
    if (stopped) return;
    stopped = true;
    await Promise.all([
      hubReady.then(removeHubListener),
      ...[...caseSubscriptions.values()].map((subscription) =>
        subscription.ready.then(
          () => removeCaseListener(subscription),
          () => removeCaseListener(subscription),
        ),
      ),
    ]);
  };
}
