import { baseApi } from "../../api/baseApi";

// /api/control/payroll-rules (aeroSportsAdmin routes/control/payrollRulesRoutes.js).
const root = "/payroll-rules";

export const payrollRulesApi = baseApi.enhanceEndpoints({ addTagTypes: ["PayrollRules"] }).injectEndpoints({
  overrideExisting: import.meta.env.DEV,
  endpoints: (builder) => ({
    getPayrollRules: builder.query({
      query: () => root,
      transformResponse: (response) => response?.data,
      providesTags: ["PayrollRules"],
    }),
    getPayrollRegion: builder.query({
      query: (region) => `${root}/${encodeURIComponent(region)}`,
      transformResponse: (response) => response?.data,
      providesTags: (_result, _error, region) => [{ type: "PayrollRules", id: region }],
    }),
    savePayrollRegion: builder.mutation({
      query: ({ region, ...body }) => ({ url: `${root}/${encodeURIComponent(region)}`, method: "PUT", body }),
      transformResponse: (response) => response?.data,
      invalidatesTags: ["PayrollRules"],
    }),
    reviewPayrollRegion: builder.mutation({
      query: ({ region, ...body }) => ({ url: `${root}/${encodeURIComponent(region)}/review`, method: "POST", body }),
      transformResponse: (response) => response?.data,
      invalidatesTags: ["PayrollRules"],
    }),
  }),
});

export const { useGetPayrollRulesQuery, useGetPayrollRegionQuery, useSavePayrollRegionMutation, useReviewPayrollRegionMutation } = payrollRulesApi;

export const apiMessage = (error) => error?.data?.message || error?.error || "Something went wrong. Try again.";

// The reviewer's local date (never the UTC day from toISOString).
export function localToday(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const formatDay = (value) => {
  if (!value) return "";
  const text = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T12:00:00`) : new Date(text);
  return Number.isNaN(date.getTime()) ? text : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

export const formatWhen = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};

// Lines of a rule set as plain text, for comparing two versions.
export function definitionLines(name, definition) {
  const d = definition || {};
  return [
    `Name: ${name || ""}`,
    ...(d.summary || []).map((line) => `In plain words: ${line}`),
    ...(d.lines || []).map((line) => `${line.name} = ${line.expression}`),
    ...(d.extraLines || []).map((line) => `Extra (${line.per === "week" ? "per week" : "per day"}, ${line.kind === "amount" ? "amount" : `hours × ${line.multiplier ?? 1}`}${line.type ? `, ${line.type}` : ""}${line.required ? ", required by law" : ""}) ${line.label}: ${line.name} = ${line.expression}${line.description ? ` — ${line.description}` : ""}`),
  ];
}
