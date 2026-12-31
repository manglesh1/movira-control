export function summarizePeriod(period) {
  if (!period) return null;
  const rows = [...period.rows].sort((a, b) => (b.total_tokens ?? -1) - (a.total_tokens ?? -1));
  let offset = 0;
  const segments = rows.map(row => {
    const share = period.tokens && row.total_tokens != null ? 100 * row.total_tokens / period.tokens : 0;
    const start = offset;
    offset += share;
    return { ...row, share, start };
  });
  return { ...period, segments, fallbacks: rows.reduce((n, r) => n + r.fallbacks, 0) };
}

export function routeSummary(agents, data) {
  const rows = agents.map(agent => ({ ...agent, route: data?.agents?.[agent.id] }));
  return { rows, configured: data?.agents ? rows.filter(r => r.route?.primary?.model).length : null,
    custom: rows.filter(r => r.route?.inherit === false).length };
}
