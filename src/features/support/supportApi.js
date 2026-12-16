import {baseApi} from '../../api/baseApi';
const root='/saas/support';
export const supportApi=baseApi.injectEndpoints({endpoints:b=>({
 supportDeadlinePolicy:b.query({query:()=>`${root}/deadlines`,providesTags:['SaasControl']}),
 saveSupportDeadlinePolicy:b.mutation({query:body=>({url:`${root}/deadlines`,method:'PUT',body}),invalidatesTags:['SaasControl']}),
 supportAgents:b.query({query:()=>`${root}/agents`,providesTags:['SaasControl']}),
 saveSupportAgent:b.mutation({query:({key,...body})=>({url:key?`${root}/agents/${encodeURIComponent(key)}`:`${root}/agents`,method:key?'PATCH':'POST',body}),invalidatesTags:['SaasControl']}),
 deleteSupportAgent:b.mutation({query:key=>({url:`${root}/agents/${encodeURIComponent(key)}`,method:'DELETE'}),invalidatesTags:['SaasControl']}),
 supportLocations:b.query({query:()=>`${root}/locations`,providesTags:['SaasControl']}),
 supportReport:b.mutation({query:locationId=>({url:`${root}/report?locationId=${encodeURIComponent(locationId)}`,responseHandler:async r=>r.ok?{url:URL.createObjectURL(await r.blob())}:r.json()})}),
 controlTickets:b.query({query:args=>`${root}/tickets?${new URLSearchParams(Object.entries(args||{}).filter(([,v])=>v&&v!=='all'))}`,providesTags:['SaasControl']}),
 controlTicket:b.query({query:id=>`${root}/tickets/${id}`,providesTags:['SaasControl']}),
 setTicketOriginal:b.mutation({query:({id,original})=>({url:`${root}/tickets/${id}/original`,method:'PUT',body:{original}}),invalidatesTags:['SaasControl']}),
 changeControlTicket:b.mutation({query:({id,...body})=>({url:`${root}/tickets/${id}`,method:'PATCH',body}),invalidatesTags:['SaasControl']}),
 replyControlTicket:b.mutation({extraOptions:{isFormData:true},query:({id,body})=>({url:`${root}/tickets/${id}/messages`,method:'POST',body}),invalidatesTags:['SaasControl']}),
 controlNotifications:b.query({query:()=>`${root}/notifications?unreadOnly=true`,providesTags:['SaasControl']}),
 readControlNotification:b.mutation({query:id=>({url:`${root}/notifications/${id}/read`,method:'PATCH'}),invalidatesTags:['SaasControl']}),
 controlAttachment:b.mutation({query:id=>({url:`${root}/attachments/${id}`,responseHandler:async r=>r.ok?{url:URL.createObjectURL(await r.blob())}:r.json()})})
})});
export const {useSetTicketOriginalMutation,useSupportDeadlinePolicyQuery,useSaveSupportDeadlinePolicyMutation,useSupportAgentsQuery,useSaveSupportAgentMutation,useDeleteSupportAgentMutation,useSupportLocationsQuery,useSupportReportMutation,useControlTicketsQuery,useControlTicketQuery,useLazyControlTicketQuery,useChangeControlTicketMutation,useReplyControlTicketMutation,useControlNotificationsQuery,useReadControlNotificationMutation,useControlAttachmentMutation}=supportApi;
