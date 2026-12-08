/* FocusFlow bridge: exposes this browser's local extension activity to the dashboard. */
(() => {
  if (window.__focusFlowBridgeInstalled) return;
  window.__focusFlowBridgeInstalled = true;

  function matchesDomain(domain, configuredDomain) {
    const cleanDomain = String(domain || "").toLowerCase().replace(/^www\./, "");
    const cleanConfigured = String(configuredDomain || "").toLowerCase().trim()
      .replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
    return Boolean(cleanConfigured) && (cleanDomain === cleanConfigured || cleanDomain.endsWith(`.${cleanConfigured}`));
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const request = event.data;
    if (!request || request.type !== "FOCUSFLOW_REQUEST_USAGE") return;

    chrome.runtime.sendMessage({ type: "getLiveUsageData" }, (response) => {
      if (chrome.runtime.lastError || !response || response.error) {
        window.postMessage({
          type: "FOCUSFLOW_USAGE_RESPONSE",
          requestId: request.requestId,
          records: null,
          trackingEnabled: false,
          error: chrome.runtime.lastError?.message || response?.error || "Extension unavailable"
        }, window.location.origin);
        return;
      }
      const usageData = response.usageData || {};
      const productiveSites = response.productiveSites || [];
      const distractingSites = response.distractingSites || [];
      const totals = { ...usageData };

      if (response.activeDomain && response.activeElapsedMs > 0) {
        totals[response.activeDomain] = (Number(totals[response.activeDomain]) || 0) + response.activeElapsedMs;
      }

      const timestamp = new Date().toISOString();
      const records = Object.entries(totals).map(([domain, duration]) => {
        const category = productiveSites.some((site) => matchesDomain(domain, site))
          ? "Productive"
          : distractingSites.some((site) => matchesDomain(domain, site))
            ? "Distraction"
            : "Other";
        return { domain, duration: Number(duration) || 0, category, timestamp };
      }).filter((record) => record.duration > 0);

      window.postMessage({
        type: "FOCUSFLOW_USAGE_RESPONSE",
        requestId: request.requestId,
        records,
        trackingEnabled: response.trackingEnabled
      }, window.location.origin);
    });
  });
})();
