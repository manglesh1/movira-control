function counters(row) {
  return [row?.attempts, row?.tokens ?? row?.total_tokens];
}

function indexed(items, key) {
  return new Map(items.map(item => [key(item), item]));
}

// Missing locations, models and counters cannot establish zero usage.
export function comparePeriod({ snapshot, live, check, closed_at, digest, actor_id }) {
  if (!closed_at || !snapshot || !live || snapshot.mode !== "shadow" || live.mode !== "shadow" ||
      snapshot.organizationId !== live.organizationId || snapshot.month !== live.month ||
      snapshot.version !== live.version || !["matched", "changed", "unavailable"].includes(check)) return null;
  const rows = [];
  function add(label, before, after, always = false) {
    const frozen = counters(before);
    const current = counters(after);
    const delta = current.map((value, i) => Number.isSafeInteger(value) && Number.isSafeInteger(frozen[i])
      ? value - frozen[i] : null);
    if (always || delta.some(n => n !== 0)) rows.push({ label, frozen, current, delta });
  }
  add("Organization", snapshot, live, true);
  const location = row => String(row.locationId);
  const model = row => JSON.stringify([row.provider, row.model]);
  const oldLocations = indexed(snapshot.breakdown, location);
  const newLocations = indexed(live.breakdown, location);
  for (const id of new Set([...oldLocations.keys(), ...newLocations.keys()])) {
    const before = oldLocations.get(id)?.usage;
    const after = newLocations.get(id)?.usage;
    add("Location #" + id, before, after);
    const oldModels = indexed(before?.rows ?? [], model);
    const newModels = indexed(after?.rows ?? [], model);
    for (const key of new Set([...oldModels.keys(), ...newModels.keys()])) {
      const [provider, name] = JSON.parse(key);
      add(`#${id} · ${provider} · ${name}`, oldModels.get(key), newModels.get(key));
    }
  }
  return { snapshot, digest, closed_at, actor_id, live, check, rows };
}
