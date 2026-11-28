// Writing a build's store data (pages, products, blog posts, menus) into a store.
// Used when a download build moves to another build store (its first store went to another build),
// and later for "Finish setup" in a user's own store (Phase 5). Best effort per item: a failed item is
// named in `errors`, the rest carry on. Images stay where they are (their CDN URLs keep working).
import { gql, type MenuItem, type SetupData } from './setup-pack';

export interface ApplyResult { pages: number; products: number; posts: number; menus: number; errors: string[] }

type UserErrors = Array<{ field?: string[] | null; message: string }>;

async function mutate(shop: string, accessToken: string, query: string, variables: Record<string, unknown>, root: string): Promise<Record<string, unknown>> {
  const data = await gql<Record<string, (Record<string, unknown> & { userErrors?: UserErrors }) | null>>(shop, accessToken, query, variables);
  const result = data[root];
  if (!result) throw new Error('no result');
  const errors = result.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((error) => error.message).join('; '));
  return result;
}

export interface CreatedIds { pages: Map<string, string>; products: Map<string, string>; blogs: Map<string, string> }

/** A menu link for Shopify: PAGE / PRODUCT / BLOG when the target was created here, FRONTPAGE for "/", else HTTP. */
export function menuItemInput(item: MenuItem, ids: CreatedIds): Record<string, unknown> {
  const url = item.url || '/';
  const handle = (prefix: string) => (url.startsWith(prefix) ? decodeURIComponent(url.slice(prefix.length).split(/[/?#]/)[0]) : '');
  const items = item.items.map((child) => menuItemInput(child, ids));
  const typed = (type: string, resourceId: string | undefined) => (resourceId ? { title: item.title, type, resourceId, items } : null);
  return (url === '/' ? { title: item.title, type: 'FRONTPAGE', url: '/', items } : null)
    ?? typed('PAGE', ids.pages.get(handle('/pages/')))
    ?? typed('PRODUCT', ids.products.get(handle('/products/')))
    ?? typed('BLOG', ids.blogs.get(handle('/blogs/')))
    ?? { title: item.title, type: 'HTTP', url, items };
}

/** Create the build's pages, products, blog posts and menus in a store. */
export async function applySetupData(shop: string, accessToken: string, data: SetupData): Promise<ApplyResult> {
  const result: ApplyResult = { pages: 0, products: 0, posts: 0, menus: 0, errors: [] };
  const ids: CreatedIds = { pages: new Map(), products: new Map(), blogs: new Map() };
  const attempt = async (what: string, run: () => Promise<void>) => {
    try { await run(); } catch (error) { result.errors.push(`${what}: ${error instanceof Error ? error.message : String(error)}`); }
  };

  for (const page of data.pages) await attempt(`page ${page.handle}`, async () => {
    const created = await mutate(shop, accessToken, 'mutation($page: PageCreateInput!) { pageCreate(page: $page) { page { id } userErrors { field message } } }',
      { page: { title: page.title, handle: page.handle, body: page.body, ...(page.templateSuffix ? { templateSuffix: page.templateSuffix } : {}), isPublished: true } }, 'pageCreate');
    ids.pages.set(page.handle, String((created.page as { id: string }).id));
    result.pages += 1;
  });

  let publicationId: string | null = null;
  if (data.products.length) await attempt('Online Store channel', async () => {
    const found = await gql<{ publications: { nodes: Array<{ id: string; name: string }> } }>(shop, accessToken, '{ publications(first: 20) { nodes { id name } } }');
    publicationId = found.publications.nodes.find((node) => node.name === 'Online Store')?.id ?? null;
  });
  for (const product of data.products) await attempt(`product ${product.handle}`, async () => {
    const optionNames = product.options.length ? product.options : ['Title'];
    const variants = product.variants.length ? product.variants : [{ price: '0.00', compareAtPrice: null, sku: null, options: [{ name: 'Title', value: 'Default Title' }] }];
    const valueOf = (variant: (typeof variants)[number], name: string) => variant.options.find((option) => option.name === name)?.value ?? 'Default Title';
    const created = await mutate(shop, accessToken, 'mutation($input: ProductSetInput!) { productSet(input: $input, synchronous: true) { product { id } userErrors { field message } } }', {
      input: {
        title: product.title, handle: product.handle, descriptionHtml: product.descriptionHtml, vendor: product.vendor, productType: product.productType, tags: product.tags, status: 'ACTIVE',
        productOptions: optionNames.map((name) => ({ name, values: [...new Set(variants.map((variant) => valueOf(variant, name)))].map((value) => ({ name: value })) })),
        variants: variants.map((variant) => ({
          price: variant.price, ...(variant.compareAtPrice ? { compareAtPrice: variant.compareAtPrice } : {}), ...(variant.sku ? { sku: variant.sku } : {}),
          optionValues: optionNames.map((name) => ({ optionName: name, name: valueOf(variant, name) })),
        })),
        files: product.images.map((image) => ({ originalSource: image.url, contentType: 'IMAGE', alt: image.alt ?? '' })),
      },
    }, 'productSet');
    const id = String((created.product as { id: string }).id);
    ids.products.set(product.handle, id);
    result.products += 1;
    if (publicationId) await mutate(shop, accessToken, 'mutation($id: ID!, $input: [PublicationInput!]!) { publishablePublish(id: $id, input: $input) { userErrors { field message } } }', { id, input: [{ publicationId }] }, 'publishablePublish');
  });

  for (const blog of data.blogs) await attempt(`blog ${blog.handle}`, async () => {
    const created = await mutate(shop, accessToken, 'mutation($blog: BlogCreateInput!) { blogCreate(blog: $blog) { blog { id } userErrors { field message } } }', { blog: { title: blog.title, handle: blog.handle } }, 'blogCreate');
    const blogId = String((created.blog as { id: string }).id);
    ids.blogs.set(blog.handle, blogId);
    for (const article of blog.articles) await attempt(`post ${article.handle}`, async () => {
      await mutate(shop, accessToken, 'mutation($article: ArticleCreateInput!) { articleCreate(article: $article) { article { id } userErrors { field message } } }', {
        article: { blogId, title: article.title, handle: article.handle, body: article.body, tags: article.tags, isPublished: true, author: { name: article.author || data.projectName }, ...(article.image ? { image: { url: article.image } } : {}) },
      }, 'articleCreate');
      result.posts += 1;
    });
  });

  for (const menu of data.menus) await attempt(`menu ${menu.handle}`, async () => {
    await mutate(shop, accessToken, 'mutation($title: String!, $handle: String!, $items: [MenuItemCreateInput!]!) { menuCreate(title: $title, handle: $handle, items: $items) { menu { id } userErrors { field message } } }',
      { title: menu.title, handle: menu.handle, items: menu.items.map((item) => menuItemInput(item, ids)) }, 'menuCreate');
    result.menus += 1;
  });
  return result;
}
