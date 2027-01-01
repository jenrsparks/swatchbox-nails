import { getDb } from './db';
import type { ProductType } from '../products';

export type CatalogFilter = {
  type?: ProductType;
  search?: string;
  brands?: string[];
  productLines?: string[];
  careTypes?: string[];
  colors?: string[];
  inclusions?: string[];
  opacities?: string[];
  effects?: string[];
  noInclusions?: boolean;
  noOpacity?: boolean;
  noEffects?: boolean;
  magnetic?: string[];
  review?: string[];
  sort?: string;
};

export interface PolishCatalogEntry {
  id: number;
  name: string;
  inventoryId: string | null;
  productUrl: string;
  notes: string;
  createdAt: string;
  brandId: number;
  brand: string;
  type: ProductType;
  nailCareTypeId: number | null;
  nailCareType: string | null;
  myRating: number | null;
  tags: { color: string[]; finish: string[]; effect: string[] };
  designations: { magnetic: boolean; inclusion: string[]; opacity: string | null; effect: string[]; needsReview: boolean; legacyPending: boolean };
  legacyDesignations: { category: string; name: string }[];
  ratings: { userId: number; username: string; value: number; active: boolean }[];
  photos: { id: number; label: string; cover: boolean; url: string }[];
  personalNote: string;
  collectionId: number | null;
  collectionName: string | null;
  productLineId: number | null;
  productLineName: string | null;
}

export interface ProductLine {
  id: number;
  brandId: number;
  brand: string;
  name: string;
  productCount: number;
  products: CatalogLineProduct[];
}

export interface CatalogLineProduct {
  id: number;
  name: string;
  type: ProductType;
  brand: string;
  coverUrl: string | null;
}

export interface CatalogCollection {
  id: number;
  name: string;
  description: string;
  link: string;
  imageUrl: string | null;
  createdAt: string;
  polishes: {
    id: number;
    name: string;
    type: ProductType;
    brand: string;
    coverUrl: string | null;
  }[];
}

export type CollectionFilter = {
  search?: string;
  sort?: string;
};

function normalizedNames(values: string[] | undefined): string[] {
  return [...new Set((values ?? []).map((value) => value.trim()).filter(Boolean))];
}

export function getPolishes(userId: number, filter: CatalogFilter = {}) {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number)[] = [userId];
  const query = filter.search?.trim().toLocaleLowerCase();
  if (query) {
    const partial = `%${query.replace(/[\\%_]/g, '\\$&')}%`;
    clauses.push(`(
      LOWER(p.name) LIKE ? ESCAPE '\\' OR LOWER(b.name) LIKE ? ESCAPE '\\'
      OR LOWER(p.notes) LIKE ? ESCAPE '\\'
      OR LOWER(COALESCE(pl.name, '')) LIKE ? ESCAPE '\\'
      OR LOWER(COALESCE(p.inventory_id, '')) = ? OR CAST(p.id AS TEXT) = ?
      OR EXISTS (SELECT 1 FROM personal_notes pn WHERE pn.polish_id = p.id AND pn.user_id = ? AND LOWER(pn.note) LIKE ? ESCAPE '\\')
    )`);
    params.push(partial, partial, partial, partial, query, query.startsWith('#') ? query.slice(1) : query, userId, partial);
  }

  const brandNames = normalizedNames(filter.brands);
  if (brandNames.length) {
    clauses.push(`b.name IN (${brandNames.map(() => '?').join(',')})`);
    params.push(...brandNames);
  }
  const productLineNames = normalizedNames(filter.productLines);
  if (productLineNames.length) {
    clauses.push(`pl.name IN (${productLineNames.map(() => '?').join(',')})`);
    params.push(...productLineNames);
  }
  if (filter.type) {
    clauses.push('p.type = ?');
    params.push(filter.type);
  }
  const careTypeNames = normalizedNames(filter.careTypes);
  if (careTypeNames.length) {
    clauses.push(`nct.name IN (${careTypeNames.map(() => '?').join(',')})`);
    params.push(...careTypeNames);
  }
  for (const [category, names] of [['color', normalizedNames(filter.colors)]] as const) {
    if (!names.length) continue;
    clauses.push(`EXISTS (
      SELECT 1 FROM polish_tags ptag JOIN tags t ON t.id = ptag.tag_id
      WHERE ptag.polish_id = p.id AND t.category = ? AND t.name IN (${names.map(() => '?').join(',')})
    )`);
    params.push(category, ...names);
  }
  for (const [category, names, includeEmpty] of [
    ['inclusion', normalizedNames(filter.inclusions), filter.noInclusions],
    ['opacity', normalizedNames(filter.opacities), filter.noOpacity],
    ['effect', normalizedNames(filter.effects), filter.noEffects]
  ] as const) {
    if (!names.length && !includeEmpty) continue;
    const match = category === 'opacity'
      ? 'EXISTS (SELECT 1 FROM polish_designation_state ds JOIN designation_choices dc ON dc.id = ds.opacity_id WHERE ds.polish_id = p.id AND dc.name IN ('
      : 'EXISTS (SELECT 1 FROM polish_designations pd JOIN designation_choices dc ON dc.id = pd.choice_id WHERE pd.polish_id = p.id AND dc.category = ? AND dc.name IN (';
    const empty = category === 'opacity'
      ? 'NOT EXISTS (SELECT 1 FROM polish_designation_state ds WHERE ds.polish_id = p.id AND ds.opacity_id IS NOT NULL)'
      : `NOT EXISTS (SELECT 1 FROM polish_designations pd JOIN designation_choices dc ON dc.id = pd.choice_id WHERE pd.polish_id = p.id AND dc.category = '${category}')`;
    const alternatives: string[] = [];
    if (names.length) {
      alternatives.push(`${match}${names.map(() => '?').join(',')}))`);
      if (category !== 'opacity') params.push(category);
      params.push(...names);
    }
    if (includeEmpty) alternatives.push(empty);
    clauses.push(`(${alternatives.join(' OR ')})`);
  }
  const magnetic = normalizedNames(filter.magnetic).filter((value) => value === 'true' || value === 'false');
  if (magnetic.length === 1) {
    clauses.push(`COALESCE((SELECT magnetic FROM polish_designation_state WHERE polish_id = p.id), 0) = ?`);
    params.push(Number(magnetic[0] === 'true'));
  }
  if (filter.review?.includes('needed')) {
    clauses.push('EXISTS (SELECT 1 FROM polish_designation_state WHERE polish_id = p.id AND needs_review = 1)');
  }

  const orderBy: Record<string, string> = {
    brand: 'b.name COLLATE NOCASE, p.name COLLATE NOCASE',
    date: 'p.created_at DESC, p.id DESC',
    myrating_desc: 'COALESCE(my_rating.value, 0) DESC, p.name COLLATE NOCASE',
    myrating_asc: 'COALESCE(my_rating.value, 0), p.name COLLATE NOCASE'
  };
  const order = orderBy[filter.sort ?? ''] ?? 'p.name COLLATE NOCASE';
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const polishes = db.prepare(`
    SELECT p.id, p.name, p.inventory_id AS inventoryId, p.product_url AS productUrl, p.notes, p.created_at AS createdAt,
      b.id AS brandId, b.name AS brand, p.type, nct.id AS nailCareTypeId, nct.name AS nailCareType,
      my_rating.value AS myRating, p.collection_id AS collectionId, c.name AS collectionName,
      pl.id AS productLineId, pl.name AS productLineName
    FROM polishes p
    JOIN brands b ON b.id = p.brand_id
    LEFT JOIN nail_care_types nct ON nct.id = p.nail_care_type_id
    LEFT JOIN product_lines pl ON pl.id = p.product_line_id
    LEFT JOIN collections c ON c.id = p.collection_id
    LEFT JOIN ratings my_rating ON my_rating.polish_id = p.id AND my_rating.user_id = ?
    ${where}
    ORDER BY ${order}
  `).all(...params) as Omit<PolishCatalogEntry, 'tags' | 'ratings' | 'photos' | 'personalNote' | 'designations' | 'legacyDesignations'>[];

  const tagRows = db.prepare(`
    SELECT pt.polish_id, t.category, t.name FROM polish_tags pt
    JOIN tags t ON t.id = pt.tag_id
  `).all() as { polish_id: number; category: string; name: string }[];
  const ratingRows = db.prepare(`
    SELECT r.polish_id, r.value, r.user_id, u.username, u.active FROM ratings r JOIN users u ON u.id = r.user_id
  `).all() as { polish_id: number; value: number; user_id: number; username: string; active: number }[];
  const photoRows = db.prepare('SELECT id, polish_id, label, is_cover FROM photos ORDER BY id')
    .all() as { id: number; polish_id: number; label: string; is_cover: number }[];
  const ownNotes = db.prepare('SELECT polish_id, note FROM personal_notes WHERE user_id = ?')
    .all(userId) as { polish_id: number; note: string }[];
  const states = db.prepare(`SELECT s.polish_id, s.magnetic, s.needs_review, s.legacy_pending, c.name AS opacity
    FROM polish_designation_state s LEFT JOIN designation_choices c ON c.id = s.opacity_id`).all() as
    { polish_id: number; magnetic: number; needs_review: number; legacy_pending: number; opacity: string | null }[];
  const choices = db.prepare(`SELECT pd.polish_id, c.category, c.name FROM polish_designations pd
    JOIN designation_choices c ON c.id = pd.choice_id`).all() as { polish_id: number; category: string; name: string }[];
  const legacy = db.prepare('SELECT polish_id, category, name FROM legacy_designations ORDER BY category, name COLLATE NOCASE')
    .all() as { polish_id: number; category: string; name: string }[];

  return polishes.map((polish): PolishCatalogEntry => {
    const id = polish.id;
    const tags = { color: [] as string[], finish: [] as string[], effect: [] as string[] };
    for (const tag of tagRows) if (tag.polish_id === id) tags[tag.category as keyof typeof tags].push(tag.name);
    const state = states.find((item) => item.polish_id === id);
    return {
      ...polish,
      tags,
      designations: {
        magnetic: Boolean(state?.magnetic), opacity: state?.opacity ?? null,
        inclusion: choices.filter((item) => item.polish_id === id && item.category === 'inclusion').map((item) => item.name),
        effect: choices.filter((item) => item.polish_id === id && item.category === 'effect').map((item) => item.name),
        needsReview: Boolean(state?.needs_review), legacyPending: Boolean(state?.legacy_pending)
      },
      legacyDesignations: legacy.filter((item) => item.polish_id === id).map(({ category, name }) => ({ category, name })),
      ratings: ratingRows.filter((rating) => rating.polish_id === id).map((rating) => ({
        userId: rating.user_id, username: rating.username, value: rating.value, active: Boolean(rating.active)
      })),
      photos: photoRows.filter((photo) => photo.polish_id === id).map((photo) => ({
        id: photo.id, label: photo.label, cover: Boolean(photo.is_cover), url: `/images/${photo.id}`
      })),
      personalNote: ownNotes.find((note) => note.polish_id === id)?.note ?? ''
    };
  });
}

export function getTaxonomy() {
  const db = getDb();
  return {
    brands: db.prepare(`
      SELECT b.id, b.name, b.website, COUNT(p.id) AS productCount FROM brands b
      LEFT JOIN polishes p ON p.brand_id = b.id GROUP BY b.id ORDER BY b.name COLLATE NOCASE
    `).all() as { id: number; name: string; website: string; productCount: number }[],
    productLines: db.prepare(`
      SELECT pl.id, pl.brand_id AS brandId, pl.name, b.name AS brand,
        COUNT(p.id) AS productCount
      FROM product_lines pl
      JOIN brands b ON b.id = pl.brand_id
      LEFT JOIN polishes p ON p.product_line_id = pl.id
      GROUP BY pl.id
      ORDER BY b.name COLLATE NOCASE, pl.name COLLATE NOCASE
    `).all() as { id: number; brandId: number; name: string; brand: string; productCount: number }[],
    nailCareTypes: db.prepare(`
      SELECT t.id, t.name, COUNT(p.id) AS productCount FROM nail_care_types t
      LEFT JOIN polishes p ON p.nail_care_type_id = t.id GROUP BY t.id ORDER BY t.name COLLATE NOCASE
    `).all() as { id: number; name: string; productCount: number }[],
    tags: db.prepare('SELECT id, category, name FROM tags ORDER BY category, name COLLATE NOCASE').all() as { id: number; category: string; name: string }[],
    designations: db.prepare('SELECT id, category, name FROM designation_choices ORDER BY name COLLATE NOCASE').all() as { id: number; category: 'inclusion' | 'opacity' | 'effect'; name: string }[]
  };
}

// Brand and tag choices limited to what the products of one type actually use.
export function getFilterOptions(type: ProductType) {
  const db = getDb();
  const brands = db.prepare(`
    SELECT DISTINCT b.name FROM brands b JOIN polishes p ON p.brand_id = b.id
    WHERE p.type = ? ORDER BY b.name COLLATE NOCASE
  `).all(type) as { name: string }[];
  const productLines = db.prepare(`
    SELECT DISTINCT pl.name FROM product_lines pl
    JOIN polishes p ON p.product_line_id = pl.id
    WHERE p.type = ? ORDER BY pl.name COLLATE NOCASE
  `).all(type) as { name: string }[];
  const tags = db.prepare(`
    SELECT DISTINCT t.category, t.name FROM tags t
    JOIN polish_tags pt ON pt.tag_id = t.id JOIN polishes p ON p.id = pt.polish_id
    WHERE p.type = ? ORDER BY t.name COLLATE NOCASE
  `).all(type) as { category: string; name: string }[];
  const tagNames = (category: string) => tags.filter((tag) => tag.category === category).map((tag) => tag.name);
  const used = db.prepare(`
    SELECT DISTINCT c.category, c.name FROM designation_choices c
    JOIN polish_designations pd ON pd.choice_id = c.id JOIN polishes p ON p.id = pd.polish_id WHERE p.type = ?
    UNION SELECT DISTINCT c.category, c.name FROM designation_choices c
    JOIN polish_designation_state s ON s.opacity_id = c.id JOIN polishes p ON p.id = s.polish_id WHERE p.type = ?
    ORDER BY 2 COLLATE NOCASE
  `).all(type, type) as { category: string; name: string }[];
  const choices = (category: string) => used.filter((item) => item.category === category).map((item) => item.name);
  return {
    brands: brands.map((brand) => brand.name),
    productLines: productLines.map((line) => line.name),
    careTypes: getTaxonomy().nailCareTypes.map((careType) => careType.name),
    colors: tagNames('color'),
    inclusions: choices('inclusion'),
    opacities: choices('opacity'),
    effects: choices('effect')
  };
}

export function getCollectionOptions() {
  return getDb().prepare('SELECT id, name FROM collections ORDER BY name COLLATE NOCASE')
    .all() as { id: number; name: string }[];
}

export function getBrand(id: number) {
  const db = getDb();
  const brand = db.prepare('SELECT id, name, website FROM brands WHERE id = ?').get(id) as
    | { id: number; name: string; website: string }
    | undefined;
  if (!brand) return undefined;
  const productCount = (db.prepare('SELECT COUNT(*) AS count FROM polishes WHERE brand_id = ?')
    .get(id) as { count: number }).count;
  const lines = db.prepare(`
    SELECT pl.id, pl.brand_id AS brandId, pl.name, COUNT(p.id) AS productCount
    FROM product_lines pl
    LEFT JOIN polishes p ON p.product_line_id = pl.id
    WHERE pl.brand_id = ?
    GROUP BY pl.id
    ORDER BY pl.name COLLATE NOCASE
  `).all(id) as { id: number; brandId: number; name: string; productCount: number }[];
  const linesWithPreviews = lines.map((line) => ({
    ...line,
    previews: db.prepare(`
      SELECT '/images/' || ph.id AS url
      FROM photos ph
      JOIN polishes p ON p.id = ph.polish_id
      WHERE p.product_line_id = ?
        AND ph.id = (
          SELECT selected.id
          FROM photos selected
          WHERE selected.polish_id = p.id
          ORDER BY selected.is_cover DESC, selected.id
          LIMIT 1
        )
      ORDER BY p.name COLLATE NOCASE
      LIMIT 3
    `).all(line.id) as { url: string }[]
  }));
  const productsByType = db.prepare(`
    SELECT p.id, p.name, p.type, b.name AS brand,
      (SELECT '/images/' || ph.id FROM photos ph WHERE ph.polish_id = p.id
       ORDER BY ph.is_cover DESC, ph.id LIMIT 1) AS coverUrl
    FROM polishes p
    JOIN brands b ON b.id = p.brand_id
    WHERE p.brand_id = ?
    ORDER BY p.name COLLATE NOCASE
  `).all(id) as CatalogLineProduct[];
  return {
    ...brand,
    productCount,
    lines: linesWithPreviews,
    polishes: productsByType.filter((product) => product.type === 'polish'),
    nailCareProducts: productsByType.filter((product) => product.type === 'nail_care')
  };
}

export function getProductLine(id: number): ProductLine | undefined {
  const db = getDb();
  const line = db.prepare(`
    SELECT pl.id, pl.brand_id AS brandId, pl.name, b.name AS brand,
      COUNT(p.id) AS productCount
    FROM product_lines pl
    JOIN brands b ON b.id = pl.brand_id
    LEFT JOIN polishes p ON p.product_line_id = pl.id
    WHERE pl.id = ?
    GROUP BY pl.id
  `).get(id) as Omit<ProductLine, 'products'> | undefined;
  if (!line) return undefined;
  const products = db.prepare(`
    SELECT p.id, p.name, p.type, b.name AS brand,
      (SELECT '/images/' || ph.id FROM photos ph WHERE ph.polish_id = p.id
       ORDER BY ph.is_cover DESC, ph.id LIMIT 1) AS coverUrl
    FROM polishes p
    JOIN brands b ON b.id = p.brand_id
    WHERE p.product_line_id = ?
    ORDER BY p.name COLLATE NOCASE
  `).all(id) as CatalogLineProduct[];
  return { ...line, products };
}

export function getPolishOptions() {
  return getDb().prepare(`
    SELECT p.id, p.name, b.name AS brand
    FROM polishes p
    JOIN brands b ON b.id = p.brand_id
    ORDER BY p.name COLLATE NOCASE
  `).all() as { id: number; name: string; brand: string }[];
}

export function getCollections(filter: CollectionFilter = {}) {
  const db = getDb();
  const query = filter.search?.trim().toLocaleLowerCase();
  const clauses: string[] = [];
  const params: string[] = [];
  if (query) {
    const partial = `%${query.replace(/[\\%_]/g, '\\$&')}%`;
    clauses.push(`(
      LOWER(c.name) LIKE ? ESCAPE '\\'
      OR LOWER(c.description) LIKE ? ESCAPE '\\'
      OR LOWER(c.link) LIKE ? ESCAPE '\\'
      OR EXISTS (
        SELECT 1 FROM polishes p
        JOIN brands b ON b.id = p.brand_id
        WHERE p.collection_id = c.id
          AND (LOWER(p.name) LIKE ? ESCAPE '\\' OR LOWER(b.name) LIKE ? ESCAPE '\\')
      )
    )`);
    params.push(partial, partial, partial, partial, partial);
  }
  const order = filter.sort === 'date'
    ? 'c.created_at DESC, c.id DESC'
    : 'c.name COLLATE NOCASE';
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const collections = db.prepare(`
    SELECT c.id, c.name, c.description, c.link, c.image_filename AS imageFilename, c.created_at AS createdAt
    FROM collections c
    ${where}
    ORDER BY ${order}
  `).all(...params) as { id: number; name: string; description: string; link: string; imageFilename: string; createdAt: string }[];

  const polishRows = db.prepare(`
    SELECT p.id, p.name, p.type, p.collection_id, b.name AS brand,
      (SELECT '/images/' || ph.id FROM photos ph WHERE ph.polish_id = p.id
       ORDER BY ph.is_cover DESC, ph.id LIMIT 1) AS coverUrl
    FROM polishes p
    JOIN brands b ON b.id = p.brand_id
  `).all() as { id: number; name: string; type: ProductType; collection_id: number | null; brand: string; coverUrl: string | null }[];

  return collections.map((collection): CatalogCollection => ({
    id: collection.id,
    name: collection.name,
    description: collection.description,
    link: collection.link,
    imageUrl: collection.imageFilename ? `/collection-images/${collection.id}` : null,
    createdAt: collection.createdAt,
    polishes: polishRows
      .filter((polish) => polish.collection_id === collection.id)
      .map((polish) => ({ id: polish.id, name: polish.name, type: polish.type, brand: polish.brand, coverUrl: polish.coverUrl }))
  }));
}

export function getCollection(id: number) {
  return getCollections().find((item) => item.id === id);
}
