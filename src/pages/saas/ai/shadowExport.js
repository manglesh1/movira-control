function cell(value) {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && /^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function statementCsv(scope, data) {
  const rows = [];
  const add = (kind, values) => rows.push({ kind, mode: "shadow", month_utc: data.month,
    organization_id: scope.organizationId, selected_location_id: scope.locationId,
    plan: data.planKey, revision: data.revision, ...values });
  add("organization", { reconciliation: data.reconciliation, policy: data.overage, result: data.decision,
    allowance: data.allowance, net_credit: data.creditTokens, adjusted_allowance: data.effective,
    measured_tokens: data.tokens, incomplete: data.unknown, above_allowance: data.over, remaining: data.remaining });
  for (const {locationId, usage, limit, pricing} of data.breakdown) {
    add("location", { location_id: locationId, location_limit: limit,
      reconciliation: usage?.reconciliation ?? "unavailable", attempts: usage?.attempts,
      measured_tokens: usage?.tokens, incomplete: usage?.unknown, ledger_tokens: usage?.ledger.tokens,
      ledger_attempts: usage?.ledger.attempts, running: usage?.ledger.running,
      above_location_limit: usage?.reconciliation === "matched" && limit != null ? Math.max(0, usage.tokens - limit) : null });
    for (const row of pricing?.rows ?? usage?.rows ?? []) add("model", { location_id: locationId, provider: row.provider,
      rate_revision: pricing?.revision, currency: row.rate?.currency, input_per_million: row.rate?.input,
      output_per_million: row.rate?.output, shadow_estimate: row.estimate, provider_comparison: row.comparison,
      report_reference: row.report?.reference, reported_input: row.report?.input,
      reported_output: row.report?.output, reported_total: row.report?.total,
      model: row.model, attempts: row.attempts, fallbacks: row.fallbacks, input_tokens: row.input_tokens,
      output_tokens: row.output_tokens, measured_tokens: row.total_tokens, incomplete: row.unknown });
    for (const gap of usage?.incomplete_attempts ?? []) add("usage_gap", {
      location_id: locationId, provider: gap.provider, model: gap.model, request_id: gap.request_id,
      slot: gap.slot, time_utc: gap.at, attempt_status: gap.status, preview_job_id: gap.job_id,
      generation: gap.generation, reserved: gap.reserved, input_tokens: gap.input,
      output_tokens: gap.output, measured_tokens: gap.total,
    });
  }
  for (const row of data.credits) add("adjustment", { location_id: row.locationId, adjustment_id: row.id,
    actor_id: row.actorUserId, time_utc: row.at, adjustment_tokens: row.amount, reason: row.reason });
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))];
  return [columns.join(","), ...rows.map(row => columns.map(key => cell(row[key])).join(","))].join("\r\n") + "\r\n";
}

export function downloadStatement(scope, data) {
  const url = URL.createObjectURL(new Blob([statementCsv(scope, data)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = ["movira-shadow",scope.organizationId,scope.locationId,data.month,"r" + data.revision].join("-") + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
