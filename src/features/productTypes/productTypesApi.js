import { baseApi } from "../../api/baseApi";

// /api/control/product-types (aeroSportsAdmin docs/ref-ticket-day-prices.md).
export const productTypesApi = baseApi.enhanceEndpoints({ addTagTypes: ["ProductTypes"] }).injectEndpoints({
  overrideExisting: import.meta.env.DEV,
  endpoints: (builder) => ({
    getProductTypes: builder.query({
      query: () => "/product-types",
      transformResponse: (response) => response?.data,
      providesTags: ["ProductTypes"],
    }),
    saveProductType: builder.mutation({
      query: ({ typeId, variablePricing }) => ({ url: `/product-types/${typeId}`, method: "PUT", body: { variablePricing } }),
      invalidatesTags: ["ProductTypes"],
    }),
  }),
});

export const { useGetProductTypesQuery, useSaveProductTypeMutation } = productTypesApi;
