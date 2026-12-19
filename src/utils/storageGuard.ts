const STORAGE_SCHEMA_KEY = 'gbl_storage_schema_v';
const CURRENT_STORAGE_SCHEMA = '2026-04-perf-v1';

const KNOWN_JSON_KEYS = [
  'gbl_site_profile_cache_v1',
  'gbl_admin_sync_config_cache_v1',
  'gbl_admin_active_sessions_cache_v1',
  'gbl_admin_visitor_logs_cache_v1',
  'gbl_admin_audit_logs_cache_v1',
  'gbl_climate_scenarios_v1',
  'gbl_latest_envelope_rab_sync_v1',
  'gbl_custom_materials_v1',
  'gbl_portfolio_custom_projects_v1',
  'gbl_portfolio_hidden_ids_v1',
  'gbl_portfolio_preview_cache_v1',
  'gbl_rab_blank_boq_v1',
  'gbl_rab_green_boq_v1',
];

/**
 * Safely validates localStorage entries on app boot.
 * Purges corrupted JSON blobs or oversized legacy preview caches (>1.2MB)
 * so stale cache versions never break parsing or hit Safari iOS storage limits.
 */
export function runSafeStorageHygiene(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const prevVersion = window.localStorage.getItem(STORAGE_SCHEMA_KEY);
    for (const key of KNOWN_JSON_KEYS) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      // Guard against oversized preview caches that bloat Safari iOS memory
      if (key === 'gbl_portfolio_preview_cache_v1' && raw.length > 1_200_000) {
        window.localStorage.removeItem(key);
        continue;
      }
      try {
        JSON.parse(raw);
      } catch {
        window.localStorage.removeItem(key);
      }
    }
    if (prevVersion !== CURRENT_STORAGE_SCHEMA) {
      window.localStorage.setItem(STORAGE_SCHEMA_KEY, CURRENT_STORAGE_SCHEMA);
    }
  } catch {
    // Ignore Safari Private Mode / storage quota errors gracefully
  }
}
