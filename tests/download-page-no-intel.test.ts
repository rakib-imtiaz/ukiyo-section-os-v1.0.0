// Download page without the Intel Mac card (owner 2026-12-15: "just push for mac mini no need older apple
// versions", then "yes hide the intel card"). Intel Macs are no longer built (.github/workflows/desktop.yml).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(file, 'utf8');

describe('download page: Windows and Apple Silicon Mac only', () => {
  it('has two cards and no Intel card; the hint says the Mac app needs Apple Silicon', () => {
    const html = read('site/download.html');
    expect(html).not.toContain('data-dl="macIntel"');
    expect(html.match(/class="dl__opt is-off" data-dl="/g)).toHaveLength(2);
    expect(html).toContain('The Mac app needs Apple Silicon (M1 and newer).');
    expect(html).not.toMatch(/>Intel</);
  });
  it('the script fills two cards and tells an Intel Mac it is not supported', () => {
    const js = read('site/download.js');
    expect(js).toContain("const PLATFORMS = ['windows', 'macArm'];");
    expect(js).toContain("else if (os === 'mac') mark(arch === 'macIntel' ? [] : ['macArm']);");
    expect(js).toContain('This Mac has an Intel chip.');
  });
  it('two columns on wide screens; the installers are built without an Intel Mac', () => {
    expect(read('site/download.css')).toContain('.dl__opts { grid-template-columns: repeat(2, minmax(0, 1fr));');
    const workflow = read('.github/workflows/desktop.yml');
    expect(workflow).not.toMatch(/"macos-15-intel"\]|"macos-15-intel",/);
    expect(workflow).toContain('\'["windows-latest","macos-latest","ubuntu-22.04"]\'');
  });
});
