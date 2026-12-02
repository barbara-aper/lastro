export async function loadAgencyRanking(hub) {
  const count = await hub.agenciesCount();
  const addresses = await hub.listAgencies(0n, count);
  const agencies = await Promise.all(
    addresses.map(async (address) => ({ address, ...(await hub.getAgency(address)).toObject() })),
  );
  return agencies.sort((a, b) => (b.reputation > a.reputation ? 1 : b.reputation < a.reputation ? -1 : 0));
}

export function subscribeReputationRanking({ hub, onUpdate, onReady, onError }) {
  let stopped = false;
  let hubSubscribed = false;
  const filter = hub.filters.ReputationUpdated();

  const removeListener = async () => {
    if (!hubSubscribed) return;
    hubSubscribed = false;
    await hub.off(filter, onReputationUpdated);
  };

  const onReputationUpdated = () => {
    loadAgencyRanking(hub)
      .then((agencies) => {
        if (!stopped) onUpdate(agencies);
      })
      .catch((error) => {
        if (!stopped) onError(error);
      });
  };

  const ready = Promise.resolve()
    .then(() => hub.on(filter, onReputationUpdated))
    .then(async () => {
      hubSubscribed = true;
      if (stopped) {
        await removeListener();
      } else {
        onReady();
      }
    })
    .catch((error) => {
      if (!stopped) onError(error);
    });

  return async () => {
    if (stopped) return;
    stopped = true;
    await ready;
    await removeListener();
  };
}
