// The Admin API scopes the app gets. Fixed inside the extension on purpose: a web page can't ask
// for more. Keep identical to AUTOPILOT_SCOPES in server/factory/routes.ts and SCOPES in
// src/factory/SetupChecklist.tsx (extension/tests/manifest.test.mjs fails when they drift).
export const REQUIRED_SCOPES = 'read_files,write_files,read_locales,write_locales,read_metaobject_definitions,write_metaobject_definitions,read_metaobjects,write_metaobjects,read_online_store_pages,write_online_store_pages,read_products,write_products,read_content,write_content,write_theme_code,read_themes,write_themes,read_translations,write_translations,read_online_store_navigation,write_online_store_navigation';

/** Default app name in the customer's Dev Dashboard (max 30 characters there). */
export const DEFAULT_APP_NAME = 'Manasites';
