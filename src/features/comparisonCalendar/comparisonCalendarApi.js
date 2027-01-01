import { baseApi } from "../../api/baseApi";

// /api/control/comparison-calendar (aeroSportsAdmin routes/control/comparisonCalendarRoutes.js).
const root = "/comparison-calendar";

export const comparisonCalendarApi = baseApi.enhanceEndpoints({ addTagTypes: ["ComparisonCalendar"] }).injectEndpoints({
  overrideExisting: import.meta.env.DEV,
  endpoints: (builder) => ({
    getComparisonRegions: builder.query({
      query: () => root,
      transformResponse: (response) => response?.data,
      providesTags: ["ComparisonCalendar"],
    }),
    getComparisonRegion: builder.query({
      query: ({ region, year }) => ({ url: `${root}/${encodeURIComponent(region)}`, params: { year } }),
      transformResponse: (response) => response?.data,
      providesTags: ["ComparisonCalendar"],
    }),
    getCalendarPush: builder.query({
      query: ({ year }) => ({ url: `${root}/push`, params: { year } }),
      transformResponse: (response) => response?.data,
      providesTags: ["ComparisonCalendar"],
    }),
    pushCalendar: builder.mutation({
      query: (body) => ({ url: `${root}/push`, method: "POST", body }),
      transformResponse: (response) => response?.data,
      invalidatesTags: ["ComparisonCalendar"],
    }),
    saveComparisonDate: builder.mutation({
      query: ({ region, ...body }) => ({ url: `${root}/${encodeURIComponent(region)}/events`, method: "PUT", body }),
      invalidatesTags: ["ComparisonCalendar"],
    }),
    removeComparisonDate: builder.mutation({
      query: ({ region, eventKey, year }) => ({ url: `${root}/${encodeURIComponent(region)}/events/${eventKey}/${year}`, method: "DELETE" }),
      invalidatesTags: ["ComparisonCalendar"],
    }),
  }),
});

export const { useGetComparisonRegionsQuery, useGetComparisonRegionQuery, useGetCalendarPushQuery, usePushCalendarMutation, useSaveComparisonDateMutation, useRemoveComparisonDateMutation } = comparisonCalendarApi;
