export function column(key, label, render, width = 155) {
  return {key, label, render, width, sortable:false};
}

export const timestamp = column("created_at", "Created", row =>
  <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString()}</time>, 185);

