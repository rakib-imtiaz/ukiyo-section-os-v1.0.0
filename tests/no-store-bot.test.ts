// Owner 2026-12-11: "completely remove the bot part from the desktop version … only the user has to
// provide the client id and pass for their store". No screen can start the store bot (the Manasites
// browser that made stores and fetched keys); the keys screen shows six plain steps instead.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KEY_STEPS, SCOPES } from '../src/factory/StoreKeysGuide';

const read = (path: string) => readFileSync(path, 'utf8');

describe('no store bot in the app', () => {
  it('no screen calls the bot (easy mode, key collectors, the Manasites browser)', () => {
    for (const file of ['src/factory/EasyFlow.tsx', 'src/factory/NewJobWizard.tsx', 'src/factory/JobDetail.tsx', 'src/factory/SettingsPanel.tsx', 'src/StoresPage.tsx', 'src/BuildFolderCard.tsx', 'src/HomeScreen.tsx', 'src/factory/api.ts']) {
      const source = read(file);
      expect(source, file).not.toMatch(/api\.easy[A-Z]|easyStart|easyStatus|easySigninWindow|easyProfile|collectKeys/);
      expect(source, file).not.toContain('Let Manasites do it');
      expect(source, file).not.toContain('Manasites browser');
    }
    expect(existsSync('src/factory/SetupChecklist.tsx')).toBe(false);
    expect(existsSync('src/factory/StoreCheckCard.tsx')).toBe(false);
  });

  it('the desktop goes from the website straight to the store screens', () => {
    const flow = read('src/factory/EasyFlow.tsx');
    expect(flow).toContain('const afterWebsite = hosted ? 2 : 3;');
    expect(flow).not.toContain('How should the Shopify store be set up?');
    expect(flow).toContain('Build a Shopify theme from your website');
  });

  it('the keys screen shows the plain guide, and the store admin opens in the user’s own browser', () => {
    const wizard = read('src/factory/NewJobWizard.tsx');
    expect(wizard).toContain('<StoreKeysGuide shop={normalizedShop} guide={keysGuide} />');
    expect(wizard).not.toContain('Keys collected!');
    const guide = read('src/factory/StoreKeysGuide.tsx');
    // Six steps, shown one at a time since 2026-12-13 (owner-notes-1213-wizard.test.tsx).
    expect(KEY_STEPS).toHaveLength(6);
    expect(guide).toContain('Is “Install app” greyed out?');
    expect(guide).toContain('Another store you own? Install the same app on it (step 4) and use the same two keys.');
    expect(read('src/factory/JobDetail.tsx')).toContain("window.open(`https://admin.shopify.com/store/${handle}${adminPath}`, '_blank', 'noopener');");
  });

  it('the scope list to copy is the one the server checks', () => {
    const routes = read('server/factory/routes.ts');
    const server = /AUTOPILOT_SCOPES\s*=\s*'([^']+)'/.exec(routes)?.[1];
    expect(server).toBe(SCOPES);
  });
});
