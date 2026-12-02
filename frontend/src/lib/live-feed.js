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
    if (!subscription.subscribed) return;
    subscription.subscribed = false;
    await subscription.claim.off(subscription.filter, subscription.listener);
  };

  const subscribeToCase = (address) => {
    if (stopped) return Promise.resolve();

    const key = address.toLowerCase();
    const existing = caseSubscriptions.get(key);
    if (existing) return existing.ready;

    const claim = caseContract(address, provider);
    const filter = claim.filters.VerdictPublished();
    const listener = (payload) => {
      if (stopped) return;
      const [contentHash, agency, verdict, reportCid] = payload.args;
      const event = payload.log;
      onEvent({
        id: `${event.transactionHash}-${event.index}`,
        name: "VerdictPublished",
        contentHash,
        agency,
        verdict: Number(verdict),
        reportCid,
        blockNumber: event.blockNumber,
        logIndex: event.index,
        transactionHash: event.transactionHash,
      });
    };
    const subscription = { claim, filter, listener, subscribed: false, ready: null };
    caseSubscriptions.set(key, subscription);
    subscription.ready = Promise.resolve()
      .then(() => claim.on(filter, listener))
      .then(async () => {
        subscription.subscribed = true;
        if (stopped) await removeCaseListener(subscription);
      })
      .catch((error) => {
        caseSubscriptions.delete(key);
        throw error;
      });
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
        subscription.ready.then(() => removeCaseListener(subscription)),
      ),
    ]);
  };
}
