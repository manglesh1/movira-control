import { FiCalendar, FiCreditCard, FiSliders, FiImage, FiBarChart2 } from "react-icons/fi";
import { useEffect } from "react";
import { Sections } from "./ai/ActivityList";
import AiSelect from "./ai/AiSelect";
import ConfirmAction from "./ai/ConfirmAction";
import StaffReviews from "./ai/StaffReviews";
import AccessPanel from "./ai/AccessPanel";
import BillingPeriods from "./ai/BillingPeriods";
import { createElement } from "react";
import { useState } from "react";
import { FiMessageSquare, FiActivity, FiShield, FiBookOpen, FiBox, FiCpu, FiGrid, FiList, FiRefreshCw } from "react-icons/fi";
import PageLayout from "../../layouts/PageLayout";
import SubscriptionAllowance from "./ai/SubscriptionAllowance";
import RequestLimits from "./ai/RequestLimits";
import { useGetRequestLimitsQuery, useGetAiAllowanceQuery, useGetAiScopesQuery, useGetAiOverviewQuery, useGetCalendarAgentLocationsQuery, useGetModelStatusQuery } from "../../features/saas/moviraControlApi";
import ModelGateway from "./ModelGateway";
import { Attempts, ShadowQuota } from "./ai/Usage";
import { AgentPanel, Knowledge, Requests } from "./ai/AgentPanels";
import GuestKnowledge from "./ai/knowledge/GuestKnowledge";
import CalendarDefaults from "./ai/knowledge/CalendarDefaults";
import Creative from "./ai/knowledge/Creative";
import Policies from "./ai/knowledge/Policies";
import KnowledgeSync from "./ai/knowledge/KnowledgeSync";
import Overview from "./ai/Overview";
import "./ai/control.css";
import "./ai/dashboard.css";
import "./ai/usage.css";
import WorkflowMonitor from "./ai/WorkflowMonitor";

const sectionHelp = {
  Overview: "Monitor requests, token use and model availability for this location.",
  Agents: "Review each agent and open its configuration.",
  Models: "Set location defaults and choose which agents use their own models.",
  "Usage & quotas": "Review billing periods, allowances and request history.",
  Knowledge: "Manage policy overrides, guest content and knowledge sources.",
  "AI feedback": "Review answers, investigate errors and track corrections.",
  "Jobs & audit": "Trace workflows and inspect individual provider attempts.",
  "Access & security": "Manage access and review security events.",
};

const tabs = [
  ["Overview", FiGrid], ["Agents", FiBox], ["Models", FiCpu],
  ["Usage & quotas", FiActivity], ["Knowledge", FiBookOpen], ["AI feedback", FiMessageSquare], ["Jobs & audit", FiList], ["Access & security", FiShield],
];

import { useConfirmAction } from "./ai/useConfirmAction";
import "./ai/workspace.css";

export default function ControlAgents() {
  return <ConfirmAction><ControlContent /></ConfirmAction>;
}

function ControlContent() {
  const ask = useConfirmAction();
  const scopes = useGetAiScopesQuery(undefined, { refetchOnMountOrArgChange: true });
  const rows = scopes.currentData || [];
  const [selection, select] = useState(null);
  const [page, setPage] = useState("Overview");
  const [usageTab, setUsageTab] = useState("Billing periods");
  const [usageMonth, setUsageMonth] = useState("");
  const [agent, setAgent] = useState("staff");
  const [routeAgent, setRouteAgent] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const organizations = new Map(rows.map(row => [row.organizationId, row.organization]));
  const scope = selection ? rows.find(row => row.organizationId === selection.organizationId && row.locationId === selection.locationId) : rows[0];
  const locations = rows.filter(row => row.organizationId === scope?.organizationId);
  async function change(next, target = page, section, month) {
    if (busy || !next || (next === scope && page === target)) return;
    if (dirty && !await ask("Leaving " + page + " will discard unsaved edits for " + scope.name + ".")) return;
    if (target === "Usage & quotas") {
      setUsageTab(section || "Billing periods");
      setUsageMonth(month || "");
    }
    if (target === "Models" && page !== "Models") setRouteAgent(page === "Agents" ? agent : "");
    setDirty(false);
    select(next);
    setPage(target);
    if (target !== page) window.scrollTo({ top: 0, behavior: "instant" });
  }
  return <PageLayout heading="AI Control" sectionKicker="Movira Control" topButton={scope && !scopes.isError && (
        <div className="ai-scope ai-header-scope">
          <label><span>Organization<span className="ac-scope-id"> #{scope.organizationId}</span></span><AiSelect aria-label="Organization" disabled={busy} value={scope.organizationId}
            onChange={e => change(rows.find(row => row.organizationId === e.target.value))}>
            {Array.from(organizations, ([id, name]) => <option value={id} key={id}>{name} (#{id})</option>)}
          </AiSelect></label>
          <label><span>Location<span className="ac-scope-id"> #{scope.locationId}</span></span><AiSelect aria-label="Location" disabled={busy} value={scope.locationId}
            onChange={e => change(locations.find(row => row.locationId === e.target.value))}>
            {locations.map(row => <option value={row.locationId} key={row.locationId}>{row.name} (#{row.locationId})</option>)}
          </AiSelect></label>
        </div>
  )}>
    <div className="ai-control">
      {scopes.isError || (!scopes.isLoading && !scope) ? <section className="ai-box" role="alert">
        Active locations unavailable. <button className="a-btn a-btn--ghost" onClick={() => { select(null); scopes.refetch(); }}>Reload locations</button>
      </section> : !scope ? <p>Loading locationsâ€¦</p> : <>
        <nav aria-label="AI Control" className="ai-tabs">{tabs.map(([name, Icon]) =>
          <button key={name} disabled={busy} aria-current={page === name ? "page" : undefined} onClick={() => change(scope, name)}>{createElement(Icon)}{name}</button>
        )}</nav>
        <Workspace key={scope.organizationId + "/" + scope.locationId} scope={scope} page={page} routeAgent={routeAgent} setRouteAgent={setRouteAgent}
          usageTab={usageTab} usageMonth={usageMonth} setUsageTab={setUsageTab} go={(target, section, month) => change(scope, target, section, month)} agent={agent} setAgent={setAgent} busy={busy} dirty={dirty} onBusy={setBusy} onDirty={setDirty}/>
      </>}
    </div>
  </PageLayout>;
}

const knowledgeSections = [
  ["Policies", FiShield],
  ["Product design", FiImage],
  ["Calendar AI", FiCalendar],
  ["Guest content", FiMessageSquare],
  ["Sync status", FiRefreshCw],
  ["Agent sources", FiBookOpen],
];

const usageSections = [
  ["Billing periods", FiCalendar, "Review organization usage, reconcile statements and close a month."],
  ["Subscription & pricing", FiCreditCard, "Set shared allowances, location limits and estimated model costs."],
  ["Request limits", FiSliders, "Control Movira AI requests at this location. These limits apply even in shadow billing mode."],
  ["Gateway limits", FiSliders, "Monitor token reservations and control when generation stops."],
  ["Creative services", FiImage, "Manage image and text formatting attempts separately."],
  ["Requests", FiBarChart2, "Compare request volume and measured tokens by operation."],
];

function Workspace({ usageTab, usageMonth, setUsageTab, scope, page, routeAgent, setRouteAgent, go, agent, setAgent, busy, dirty, onBusy, onDirty }) {
  const { organizationId, locationId } = scope;
  const query = { organizationId, locationId };
  const options = { refetchOnMountOrArgChange: true };
  const [jobsTab, setJobsTab] = useState("Workflows");
  const dashboard = page === "Overview" || page === "Agents";
  const usagePage = page === "Usage & quotas";
  const overview = useGetAiOverviewQuery(query, { ...options, skip: !dashboard && !(usagePage && usageTab === "Requests") });
  const allowance = useGetAiAllowanceQuery(query, { ...options, skip: !usagePage || !["Billing periods", "Subscription & pricing"].includes(usageTab) });
  const limits = useGetRequestLimitsQuery(query, { ...options, skip: !usagePage || usageTab !== "Request limits" });
  const models = useGetModelStatusQuery(query, { ...options, skip: !dashboard && !(usagePage && usageTab === "Gateway limits") && page !== "Models" });
  const calendar = useGetCalendarAgentLocationsQuery(query, { ...options, skip: !dashboard });
  const data = models.isError ? null : models.currentData;
  const usage = overview.isError ? null : overview.currentData;
  const operations = usage?.operations ?? (usage ? Object.entries(usage.counts || {}).map(([operation, count]) => ({ operation, count })) : null);
  const enabled = calendar.isError || !calendar.currentData ? null : calendar.currentData.some(row => String(row.venue_id) === locationId);
  const queries = [models, overview, calendar, allowance, limits].filter(q => !q.isUninitialized);
  const refreshing = queries.some(q => q.isFetching);

  const refresh = () => {
    queries.forEach(q => q.refetch());

  };

  const activeQuery = usagePage && usageTab === "Request limits" ? limits : usagePage && usageTab === "Requests" ? overview :
    usagePage && usageTab === "Subscription & pricing" ? allowance : models;
  const updated = activeQuery.fulfilledTimeStamp;
  const props = { scope, busy, operations, data, enabled, go, agent, setAgent, onBusy };
  const ask = useConfirmAction();
  const [knowledgeTab, selectKnowledge] = useState("Policies");
  useEffect(()=>{
    if (page==="Knowledge" && ["image","formatting"].includes(agent)) selectKnowledge("Product design");
  },[page,agent]);
  async function switchKnowledge(name) {
    if (name === knowledgeTab || busy) return;
    if (dirty && !await ask("Unsaved edits in " + knowledgeTab + " will be lost.")) return;
    onDirty(false);
    selectKnowledge(name);
  }
  const gatewayError = !data && <p role="status">{models.isFetching ? "Loading model routeâ€¦" : models.error?.data?.message || "Gateway unavailable for this location."}</p>;
  return <>
    <header className="ai-title ac-page-title"><div><h2>{page}{page === "Overview" && data?.shadow_quota && <span className="dash-mode"><FiShield/>{data.shadow_quota.mode === "enforce" ? "Gateway limits enforced" : "Shadow mode"}</span>}</h2><p>{sectionHelp[page]}</p></div>
      {page !== "Jobs & audit" && page !== "AI feedback" && page !== "Access & security" && page !== "Knowledge" && !(page === "Usage & quotas" && ["Billing periods","Creative services"].includes(usageTab)) && <div className="dash-refresh">{updated && !activeQuery.isError && <small>Updated {new Date(updated).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</small>}<button className="a-btn a-btn--ghost" disabled={busy || refreshing || dirty} onClick={refresh}><FiRefreshCw/>{refreshing ? "Refreshingâ€¦" : "Refresh"}</button></div>}
    </header>
    {page === "Overview" && <Overview {...props} loading={models.isLoading} gatewayFailed={models.isError} overviewFailed={overview.isError}/>}
    {page === "AI feedback" && <StaffReviews scope={query} onBusy={onBusy} onDirty={onDirty} dirty={dirty} busy={busy}/>}
    {page === "Access & security" && <AccessPanel scope={scope} onBusy={onBusy}/>}
    {page === "Agents" && <AgentPanel {...props}/>}
    {page === "Models" && (gatewayError || <ModelGateway agent={routeAgent} setAgent={id => { setRouteAgent(id); if (id && !["global", "organization"].includes(id)) setAgent(id); }} dirty={dirty} busy={busy} {...query} data={data} refreshHistory={models.refetch} onBusy={onBusy} onDirty={onDirty}/>)}
    {page === "Usage & quotas" && <div className="uq-workspace uq-console">
      <nav aria-label="Usage sections" className="dash-sections uq-tabs">
        {usageSections.map(([name, Icon]) =>
          <button key={name} disabled={busy} aria-pressed={name === usageTab} onClick={async () => {
            if (name === usageTab || (dirty && !await ask("Unsaved edits in " + usageTab + " will be lost."))) return;
            onDirty(false);
            setUsageTab(name);
          }}><Icon aria-hidden="true"/>{name}</button>)}
      </nav>
      <p className="uq-context">{usageSections.find(([name]) => name === usageTab)?.[2]}</p>
      {usageTab === "Billing periods" && <BillingPeriods initialMonth={usageMonth} refreshAllowance={allowance.refetch} scope={scope} busy={busy} dirty={dirty} onBusy={onBusy} onDirty={onDirty}/>}
      {usageTab === "Subscription & pricing" && <SubscriptionAllowance query={allowance} scope={scope} busy={busy} dirty={dirty} onBusy={onBusy} onDirty={onDirty}/>}
      {usageTab === "Creative services" && <AccessPanel limitsOnly scope={scope} onBusy={onBusy} onDirty={onDirty} dirty={dirty}/>}
      {usageTab === "Requests" && <Requests summary operations={operations} loading={overview.isLoading}/>}
      {usageTab === "Request limits" && <RequestLimits key={organizationId + "-" + locationId} scope={query} query={limits} onDirty={onDirty} onBusy={onBusy}/>}
      {usageTab === "Gateway limits" && (gatewayError || <ShadowQuota initialMonth={usageMonth} data={data} scope={scope} refresh={models.refetch} onBusy={onBusy} onDirty={onDirty} dirty={dirty} busy={busy}/>)}
    </div>}
    {page === "Knowledge" && <div className="ai-knowledge-workspace uq-workspace">
      <nav className="dash-sections uq-tabs" aria-label="Knowledge sections">
        {knowledgeSections.map(([name, Icon]) =>
          <button key={name} disabled={busy} aria-pressed={name === knowledgeTab} onClick={() => switchKnowledge(name)}><Icon aria-hidden="true"/>{name}</button>)}
      </nav>
      {knowledgeTab === "Calendar AI" && <CalendarDefaults busy={busy} onBusy={onBusy} onDirty={onDirty}/>}
      {knowledgeTab === "Product design" && <Creative key={scope.organizationId+":"+locationId} scope={scope} busy={busy} onBusy={onBusy} onDirty={onDirty}/>}
      {knowledgeTab === "Policies" && <Policies key={scope.organizationId+":"+locationId} scope={scope} busy={busy} dirty={dirty} onBusy={onBusy} onDirty={onDirty}/>}
      {knowledgeTab === "Sync status" && <KnowledgeSync scope={scope} onBusy={onBusy} dirty={dirty} busy={busy}/>}
      {knowledgeTab === "Guest content" && <GuestKnowledge scope={scope} onDirty={onDirty} onBusy={onBusy} dirty={dirty}/>}
      {knowledgeTab === "Agent sources" && <Knowledge {...props}/>}
    </div>}
    {page === "Jobs & audit" && <>
      <Sections label="Job sections" names={["Workflows", "Provider attempts"]} active={jobsTab} select={setJobsTab}/>
      {jobsTab === "Workflows" ? <WorkflowMonitor scope={scope}/> : <Attempts scope={scope}/>}
    </>}
  </>;
}
