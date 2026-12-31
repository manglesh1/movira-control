import "../../../components/aero/controlGridLayout.css";
import AeroDataGrid from "../../../components/aero/AeroDataGrid";
import { moviraControlApi } from "../../../features/saas/moviraControlApi";
import { useState } from "react";

export function Sections({ names, active, select, disabled, label }) {
  return <nav className="ac-sections" aria-label={label}>
    {names.map(name => <button key={name} type="button" disabled={disabled}
      aria-pressed={active === name} onClick={() => select(name)}>{name}</button>)}
  </nav>;
}

export function ActivityList({scope, kind, state = "", columns, title, poll = false, controls}) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const {organizationId, locationId} = scope;
  const {currentData, isFetching, isError, refetch} = moviraControlApi.useGetControlHistoryQuery(
    {organizationId, locationId, kind, state, page, size},
    {pollingInterval: poll && page === 1 ? 30000 : 0, refetchOnMountOrArgChange:true}
  );
  const total = currentData?.total ?? 0;
  return <div className="ac-history min-w-0 mt-3">
    <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
      <h3>{title} {currentData && <span className="font-normal">· {total.toLocaleString()}</span>}</h3>
      <div className="flex items-center gap-3">{controls}
        <button type="button" className="a-btn a-btn--ghost" disabled={isFetching} onClick={refetch}>Refresh history</button>
      </div>
    </div>
    {isError ? <p role="alert">Could not load history. Refresh to try again.</p> :
      currentData && !currentData.rows.length && page > 1 ?
        <button className="a-btn" onClick={()=>setPage(1)}>Return to first page</button> :
      <AeroDataGrid columns={columns} data={currentData?.rows ?? []}
        rowKey={row => row.request_id ? row.request_id + row.slot : [row.id,row.created_at,row.annual].join("/")}
        loading={!currentData} enableExport={false} enableColumnFilters={false} enableViews={false}
        emptyTitle="No matching records" emptyHint=""
        pagination={{page,pageSize:size,total,isFetching,pageSizeOptions:[10,25,50,100],
          onPageChange:setPage,onPageSizeChange:value=>{setSize(value);setPage(1);}}}/>}
  </div>;
}
