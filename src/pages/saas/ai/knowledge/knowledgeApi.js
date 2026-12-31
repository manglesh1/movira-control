import { baseApi } from "../../../../api/baseApi";

function request({ organizationId, locationId, path = "", method = "GET", body }) {
  return { url: "/saas/agents/knowledge/" + encodeURIComponent(locationId) + path,
    params: { organizationId }, method, body, timeout: 150000 };
}
function syncRequest({ organizationId, locationId, agent }) {
  return { url: "/saas/agents/knowledge-sync/" + encodeURIComponent(locationId), params: { organizationId },
    ...(agent ? { method: "POST", body: { agent } } : {}) };
}
function policyRequest({ organizationId, locationId, body }) {
  return { url: "/saas/agents/policies/" + encodeURIComponent(locationId), params: { organizationId },
    ...(body ? { method: "POST", body } : {}) };
}
const creativeRequest = ({locationId, organizationId, body}) => ({
  url: "/saas/agents/creative/" + encodeURIComponent(locationId), params: { organizationId },
  method: body ? "POST" : "GET", body
});
export const { useCalendarDefaultsQuery, useSaveCalendarDefaultsMutation, useCreativeQuery, useSaveCreativeMutation, usePolicyRulesQuery, usePublishRuleMutation, useGuestSourceQuery, useChangeGuestSourceMutation, useKnowledgeSyncQuery, useReindexKnowledgeMutation } = baseApi.injectEndpoints({
  overrideExisting: import.meta.env.DEV,
  endpoints: builder => ({
    calendarDefaults: builder.query({query: () => ({url: "/saas/agents/calendar/defaults"}), keepUnusedDataFor: 0}),
    saveCalendarDefaults: builder.mutation({query: body => ({url: "/saas/agents/calendar/defaults", method: "PUT", body})}),
    creative: builder.query({query: creativeRequest, keepUnusedDataFor: 0}),
    saveCreative: builder.mutation({query: creativeRequest}),
    policyRules: builder.query({ query: policyRequest, keepUnusedDataFor: 0 }),
    publishRule: builder.mutation({ query: policyRequest }),
    guestSource: builder.query({
      query: request, transformResponse: response => response.data, keepUnusedDataFor: 0,
    }),
    changeGuestSource: builder.mutation({ query: request }),
    knowledgeSync: builder.query({ query: syncRequest, keepUnusedDataFor: 0 }),
    reindexKnowledge: builder.mutation({ query: syncRequest }),
  }),
});
