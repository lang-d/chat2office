/**
 * Chat2Office — Zero-Server Freemium Quota & Creem.io License Key Manager
 * - Free forever: Unlimited Markdown (.md) & Print-Ready PDF + 2 native-equation Word (.docx) exports/day
 * - Pro Lifetime ($9.90 via Creem.io — direct Alipay payout, $0 upfront): Unlimited .docx + Templates + Prompt Hide + Batch
 */

export const FREE_DAILY_DOCX_LIMIT = 2;

export const STORE_CONFIG = {
  provider: "creem",
  creemProductId: "prod_6ISWKwTudwTnpB5vGsYQwN",
  checkoutUrl: "https://www.creem.io/product/prod_6ISWKwTudwTnpB5vGsYQwN",
  creemActivateEndpoint: "https://api.creem.io/v1/client/licenses/activate",
};

export function todayKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function canExportDocx(state = {}, now = new Date()) {
  if (state.isPro) return { allowed: true, remaining: Infinity, isPro: true };
  const today = todayKey(now);
  const used = state.lastDocxDate === today ? Number(state.docxUsedToday || 0) : 0;
  const remaining = Math.max(0, FREE_DAILY_DOCX_LIMIT - used);
  return { allowed: remaining > 0, remaining, used, isPro: false };
}

export function recordDocxUsage(state = {}, now = new Date()) {
  const today = todayKey(now);
  const used = state.lastDocxDate === today ? Number(state.docxUsedToday || 0) : 0;
  return {
    ...state,
    lastDocxDate: today,
    docxUsedToday: used + 1,
  };
}

/**
 * Activate a Creem.io Pro License Key directly via Creem's keyless client endpoint (zero backend, zero secret API key!).
 */
export async function activateLicenseKey(licenseKey, fetchImpl = fetch, instanceName = "Chat2Office Browser") {
  const cleanKey = String(licenseKey || "").trim();
  if (cleanKey.length < 8) {
    return { ok: false, error: "Please enter a valid license key." };
  }
  try {
    const res = await fetchImpl(STORE_CONFIG.creemActivateEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: cleanKey, instance_name: instanceName }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && (data.status === "active" || data.activated === true || data.id)) {
      return {
        ok: true,
        isPro: true,
        licenseKey: cleanKey,
        instanceId: data.instance?.id || data.id || "",
        activatedAt: new Date().toISOString(),
      };
    }
    const errMsg = Array.isArray(data.message)
      ? data.message.join("; ")
      : (data.message || data.error || `Invalid license key (HTTP ${res.status})`);
    return { ok: false, error: errMsg };
  } catch (err) {
    return { ok: false, error: `Network error: ${err.message}` };
  }
}
