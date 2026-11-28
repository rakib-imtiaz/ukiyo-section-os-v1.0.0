import { describe, expect, it } from 'vitest';
import { linkShopImages, schemaOf } from '../server/factory/image-links';

const text = (key: string, value: string) => ({ key, data: Buffer.from(value, 'utf8') });
const json = (key: string, value: unknown, header = '') => text(key, `${header}${JSON.stringify(value)}`);
const read = (files: Array<{ key: string; data: Buffer }>, key: string) => {
  const raw = files.find((file) => file.key === key)!.data.toString('utf8');
  return { raw, doc: JSON.parse(raw.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '')) };
};
const CDN = 'https://cdn.shopify.com/s/files/1/0920/1234/files/hero-bread.webp?v=1712';

const hero = text('sections/gc-hero.liquid', `<img src="{{ section.settings.image_url }}">
{% schema %}${JSON.stringify({
  name: 'Hero',
  settings: [{ type: 'image_picker', id: 'image' }, { type: 'text', id: 'image_url', default: CDN }, { type: 'image_picker', id: 'logo' }, { type: 'text', id: 'logo_url' }],
  blocks: [{ type: 'card', settings: [{ type: 'image_picker', id: 'photo' }, { type: 'text', id: 'photo_url' }] }],
})}{% endschema %}`);

describe('image links in the theme zip', () => {
  it('reads a section schema', () => {
    expect(schemaOf(hero.data.toString('utf8'))?.settings?.[0]).toMatchObject({ type: 'image_picker', id: 'image' });
    expect(schemaOf('<p>no schema</p>')).toBeNull();
  });

  it('points empty pickers at their fallback file name (schema default or saved value, blocks too)', () => {
    const template = json('templates/index.json', {
      sections: { hero: { type: 'gc-hero', settings: { logo_url: '//cdn.shopify.com/s/files/1/1/files/logo.png' }, blocks: { b1: { type: 'card', settings: { photo_url: 'https://chhgad-mu.myshopify.com/cdn/shop/files/team%20photo.jpg?v=3' } } } } },
      order: ['hero'],
    }, '/* Shopify header comment */\n');
    const result = linkShopImages([hero, template]);
    const { raw, doc } = read(result.files, 'templates/index.json');
    expect(raw.startsWith('/* Shopify header comment */')).toBe(true);
    expect(doc.sections.hero.settings.image).toBe('shopify://shop_images/hero-bread.webp');
    expect(doc.sections.hero.settings.logo).toBe('shopify://shop_images/logo.png');
    expect(doc.sections.hero.blocks.b1.settings.photo).toBe('shopify://shop_images/team photo.jpg');
    expect(result.linked).toBe(3);
    expect(result.images.map((image) => image.name).sort()).toEqual(['hero-bread.webp', 'logo.png', 'team photo.jpg']);
    expect(result.images.find((image) => image.name === 'logo.png')!.url.startsWith('https://')).toBe(true);
  });

  it('never replaces an image the build already picked, and ignores non-Shopify addresses', () => {
    const template = json('templates/page.gc_about.json', {
      sections: { a: { type: 'gc-hero', settings: { image: 'shopify://shop_images/chosen.jpg', logo_url: 'https://images.unsplash.com/photo-1.jpg' } } },
      order: ['a'],
    });
    const result = linkShopImages([hero, template]);
    const { doc } = read(result.files, 'templates/page.gc_about.json');
    expect(doc.sections.a.settings.image).toBe('shopify://shop_images/chosen.jpg');
    expect(doc.sections.a.settings.logo).toBeUndefined();
    expect(result.linked).toBe(0);
    // An unchanged file is passed through byte for byte.
    expect(result.files.find((file) => file.key === 'templates/page.gc_about.json')).toBe(template);
  });

  it('links section groups and leaves broken JSON alone', () => {
    const group = json('sections/header-group.json', { type: 'header', name: 'Header', sections: { h: { type: 'gc-hero', settings: {} } }, order: ['h'] });
    const broken = text('templates/broken.json', '{ not json');
    const result = linkShopImages([hero, group, broken]);
    expect(read(result.files, 'sections/header-group.json').doc.sections.h.settings.image).toBe('shopify://shop_images/hero-bread.webp');
    expect(result.files.find((file) => file.key === 'templates/broken.json')).toBe(broken);
  });
});
