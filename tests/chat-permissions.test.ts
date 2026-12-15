// 2026-12-16: a desktop build chat run on Claude Code gets the chat's own narrow permission list.
// A plan run can only read; an apply run can write only the planned files, by plain file name.
import { describe, expect, it } from 'vitest';
import { chatClaudePermissions } from '../server/factory/runner';

const plan = { allow: ['Read', 'Glob', 'Grep'], deny: ['Write', 'Edit', 'Bash', 'Agent', 'WebFetch'], readPaths: ['sections'] };
const apply = (writePaths: string[]) => ({ allow: ['Read', 'Glob', 'Grep', 'Edit', 'Write'], deny: ['Bash', 'Agent', 'WebFetch'], readPaths: ['sections'], writePaths });

describe('the chat permission list', () => {
  it('a plan run reads only: no Edit, no Write, no shell', () => {
    const list = chatClaudePermissions(plan);
    expect(list.allow).toEqual(['Read', 'Glob', 'Grep']);
    for (const tool of ['Edit', 'Write', 'Bash', 'Agent', 'Task', 'WebFetch', 'WebSearch', 'NotebookEdit']) expect(list.deny).toContain(tool);
  });

  it('an apply run may write only the planned files', () => {
    const list = chatClaudePermissions(apply(['sections/hero.liquid', 'assets\\theme.css']));
    expect(list.allow).toEqual(expect.arrayContaining(['Edit(./sections/hero.liquid)', 'Write(./sections/hero.liquid)', 'Edit(./assets/theme.css)']));
    expect(list.allow).not.toContain('Edit');
    expect(list.allow).not.toContain('Write');
    expect(list.deny).toEqual(expect.arrayContaining(['Bash', 'Edit(./.claude/**)', 'Write(./qa/**)', 'Edit(./react_files/**)']));
  });

  it('a file name with brackets, spaces, wildcards or .. gets no write rule', () => {
    const list = chatClaudePermissions(apply(['sections/a).liquid', 'sections/b c.liquid', 'sections/*.liquid', '../x/y.liquid', 'sections/ok.liquid']));
    const writes = list.allow.filter((rule) => rule.startsWith('Edit(') || rule.startsWith('Write('));
    expect(writes).toEqual(['Edit(./sections/ok.liquid)', 'Write(./sections/ok.liquid)']);
  });
});
