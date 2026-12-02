// Agencias ordenadas por reputacao (listAgencies + getAgency). Inclui descredenciadas (D07).
import { useEffect, useState } from "react";
import { formatTime } from "../lib/chain.js";

export function AgencyTable({ app }) {
  const { hub, version, labelOf } = app;
  const [agencies, setAgencies] = useState([]);

  useEffect(() => {
    let active = true;
    (async () => {
      const addresses = await hub.listAgencies(0n, await hub.agenciesCount());
      const infos = await Promise.all(addresses.map(async (address) => ({ address, ...(await hub.getAgency(address)).toObject() })));
      infos.sort((a, b) => (b.reputation > a.reputation ? 1 : b.reputation < a.reputation ? -1 : 0));
      if (active) setAgencies(infos);
    })();
    return () => {
      active = false;
    };
  }, [hub.target, version]);

  return (
    <section className="card">
      <h2>Agências</h2>
      <table>
        <thead>
          <tr>
            <th>Agência</th>
            <th>Situação</th>
            <th>Reputação</th>
            <th>Publicados</th>
            <th>Mantidos</th>
            <th>Revertidos</th>
            <th>Revisões</th>
            <th>Com a maioria</th>
            <th>Desde</th>
          </tr>
        </thead>
        <tbody>
          {agencies.map((a) => (
            <tr key={a.address}>
              <td>{labelOf(a.address)}</td>
              <td>{a.accredited ? "credenciada" : "descredenciada"}</td>
              <td>
                <strong>{String(a.reputation)}</strong>
              </td>
              <td>{String(a.verdictsPublished)}</td>
              <td>{String(a.verdictsUpheld)}</td>
              <td>{String(a.verdictsReverted)}</td>
              <td>{String(a.reviewsDone)}</td>
              <td>{String(a.reviewsWithMajority)}</td>
              <td>{formatTime(a.accreditedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
