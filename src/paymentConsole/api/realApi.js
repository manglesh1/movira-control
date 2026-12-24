// Real backend API for the aeroSportsAdmin server. Implements the exact same
// interface the pages consume from the mock layer, so swapping is transparent.
//
// Backend contracts are relative to the /api/control application namespace.
//
// Note: there's no /routes/org endpoint — backend's location_payment_settings
// is per-location by design; an "org default" is a frontend fiction we used to
// expose and have intentionally dropped.
import { http } from "./http.js";
import { paymentConfigPaths } from "../../features/saas/paymentConfigPaths.js";

const ORG_NAME = "Movira";

function mapUser(payload) {
  const u = payload.user || {};
  const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email;
  return {
    name,
    email: u.email,
    role: u.role,
    roleId: u.role_id,
    userId: u.user_id,
    organizationId: null,
    organizationName: ORG_NAME,
  };
}

// Location row (parks) → venue card shape. The Location model has no status
// column, so default to "active".
function mapVenue(v) {
  const modules = Array.isArray(v.saasControl?.modules) ? v.saasControl.modules : [];
  return {
    locationId: v.locationId,
    name: v.legalBusinessName,
    city: v.townOrCity || v.stateOrProvince || "",
    country: v.country || "",
    currency: v.currency || "",
    status: v.saasControl?.status || v.status || "active",
    deploymentMode: v.saasControl?.deploymentMode || "production",
    modules,
  };
}

async function getVenues() {
  const j = await http.get("/locations/all?limit=50");
  const rows = j.data || j.locations || [];
  return rows.map(mapVenue);
}

export const realApi = {
  async login({ email, password }) {
    const j = await http.post("/auth/login", { email, password });
    return { token: j.token, user: mapUser(j), locations: (j.locations || []).map(mapVenue) };
  },

  getVenues,

  async getVenue(id) {
    const list = await getVenues();
    const venue = list.find((v) => String(v.locationId) === String(id));
    if (!venue) throw new Error("Location not found.");
    return venue;
  },

  async defineTerminalCode(locationId,row,meaning) {
    return http.patch("/payments/config/terminal-codes/"+[row.provider,row.kind,row.code].map(encodeURIComponent).join("/"),
      {meaning},{locationId});
  },

  async getTerminalCodes(locationId) {
    return (await http.get("/payments/config/terminal-codes", { locationId })).data;
  },

  async getProviderSchemas(locationId) {
    return (await http.get("/payments/config/providers/schemas", { locationId })).data;
  },

  // Provider × channel routing compatibility, derived on the backend from the
  // registered adapters' capabilities (the single source of truth).
  async getCompatibility(locationId) {
    return (await http.get("/payments/config/compatibility", { locationId })).data;
  },

  async getCredentials(locationId) {
    return (await http.get("/payments/config/credentials", { locationId })).data;
  },

  async getPlatformBillingCredentials() {
    return (await http.get("/billing/credentials")).data;
  },

  async getPlatformBillingProviderSchemas() {
    return (await http.get("/billing/providers/schemas")).data;
  },

  async getPlatformBillingGateway({ channel = "payment_link", currency = "" } = {}) {
    const qs = new URLSearchParams();
    if (channel) qs.set("channel", channel);
    if (currency) qs.set("currency", currency);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return (await http.get(`/saas/platform-billing-gateway${suffix}`)).data || {};
  },

  async upsertPlatformBillingGateway(payload) {
    return (await http.put("/saas/platform-billing-gateway", payload)).data;
  },

  async createCredential(payload, contextLocationId = payload?.locationId) {
    // payload: { provider, label, mode, values, locationId? }
    // locationId === null → org-wide; numeric → per-venue.
    return (await http.post("/payments/config/credentials", payload, { locationId: contextLocationId })).data;
  },

  async createPlatformBillingCredential(payload) {
    return (await http.post("/billing/credentials", { ...payload, locationId: null })).data;
  },

  async updateCredential(credentialId, payload, locationId = null) {
    // Scope (locationId) is not patchable — it's part of the row's identity.
    return (await http.patch(`/payments/config/credentials/${credentialId}`, payload, { locationId })).data;
  },

  async deleteCredential(credentialId, locationId = null) {
    return http.del(`/payments/config/credentials/${credentialId}`, { locationId });
  },

  async testConnection(payload, contextLocationId = payload?.locationId) {
    return (await http.post("/payments/config/test-connection", payload, { locationId: contextLocationId })).data;
  },

  async testPlatformBillingConnection(payload) {
    return (await http.post("/billing/test-connection", payload)).data;
  },

  async getCredentialAuditLog(credentialId, { limit = 100, locationId = null } = {}) {
    // Super-admin only on the backend — the controller will 403 for
    // venue-managers. The UI passes the 403 message through.
    const j = await http.get(
      `/payments/config/credentials/${credentialId}/audit-log?limit=${limit}`,
      { locationId }
    );
    return j.data || [];
  },

  // ── Routes (location_payment_settings) ───────────────────────────────

  async getVenueRoutes(locationId) {
    // Expected shape: { online_booking: { provider, mode, adapterKey, priority }, ... }
    return (await http.get(paymentConfigPaths.routeList(locationId))).data || {};
  },

  async upsertVenueRoute({ locationId, channel, provider, mode, adapterKey, priority = 100 }) {
    return (
      await http.put(paymentConfigPaths.route(locationId, channel), {
        provider,
        mode,
        adapterKey,
        priority,
      })
    ).data;
  },

  async deleteVenueRoute({ locationId, channel }) {
    return http.del(paymentConfigPaths.route(locationId, channel));
  },

  async resolveRouteCredential({ provider, locationId, mode }) {
    // POST so we don't have to URL-encode three fields. Backend may also
    // expose a GET variant — both shapes are tolerated here.
    const j = await http.post(`/payments/config/routes/resolve`, {
      provider,
      locationId,
      mode,
    });
    return j.data || null;
  },

  // ── POS tree: Venue → Terminal (PosDevice) → Reader (PaymentTerminal) ──
  // The card-machine hierarchy. Readers persist in payment_terminals with a
  // Terminal binding + default. Terminals (tills) are managed via /pos/devices.
  async getPosTree(locationId) {
    const j = await http.get(paymentConfigPaths.posTree(locationId));
    return j.data || { provider: null, enrollment: null, routed: false, terminals: [] };
  },

  async updateParkTerminalCloud(locationId, body) {
    return (await http.patch(`/payments/config/locations/${locationId}/terminal-cloud`, body, { locationId })).data;
  },

  // Register unassigned park inventory; POS assignment is a separate operation.
  async addReader({ locationId, posDeviceId, ...body }) {
    const j = await http.post(
      posDeviceId == null ? `/payments/config/locations/${locationId}/readers`
        : paymentConfigPaths.terminalReaders(locationId, posDeviceId),
      body
    );
    return j.data;
  },

  async updateReader(terminalId, { locationId, ...body } = {}) {
    return (
      await http.patch(
        `/payments/config/readers/${terminalId}`,
        body,
        { locationId }
      )
    ).data;
  },

  async testReaderConnection({ locationId, ...body }) {
    return (await http.post(`/payments/config/locations/${locationId}/readers/test`, body, { locationId })).data;
  },

  async checkReaderPayment({ locationId, transactionId }) {
    return http.get(`/payments/terminal/${transactionId}/status`, { locationId });
  },

  async removeReaderRow(terminalId, locationId) {
    return http.del(`/payments/config/readers/${terminalId}`, { locationId });
  },

  // ── Terminals (tills) — PosDevice CRUD via the POS controller ──
  async createTerminal({ locationId, name }) {
    const j = await http.post(`/pos/devices`, { locationId, name });
    return j.data || j;
  },

  async updateTerminal(posDeviceId, { locationId, ...settings }) {
    return http.put(`/pos/devices/${posDeviceId}`, { locationId, ...settings }, { locationId });
  },

  async regenerateTerminalPairing(posDeviceId, locationId) {
    return (await http.post(`/pos/devices/${posDeviceId}/regenerate-pairing-code`, {}, { locationId })).data;
  },
};
