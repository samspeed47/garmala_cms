import fs from "fs-extra";
import path from "path";
import Papa from "papaparse";
import crypto from "crypto";

export interface AppSettings {
  spreadsheetId: string;
  driveFolderId: string;
  serviceAccountPath: string;
  catalogRoot: string;
  customCategories?: string[];
}

export interface SyncDbEntry {
  fileId: string;
  viewLink: string;
  md5: string;
  uploadedAt: string;
}

export interface SyncDb {
  uploads: Record<string, SyncDbEntry>; // Maps localRelativePath -> SyncDbEntry
}

export interface StoryBlock {
  type: "text" | "quote" | "image" | "list";
  content: string | string[]; // Can be string or list of items
}

export interface ProductSpecification {
  key: string;
  value: string;
}

export interface ProductVariant {
  slug: string;
  name: string;      // e.g. "Brushed Brass"
  type: "Color" | "Size" | "Material";
  value: string;     // e.g. "#D4AF37"
  price: string;     // e.g. "PKR 135,000"
  isDefault: boolean;
  heroImage?: string;     // Local path or direct Drive link if already sync'd
  galleryImages?: string[]; // Comma separated direct Drive links or local paths
}

export interface ProductData {
  id: string; // e.g. "matte-onyx-faucet"
  slug: string;
  category_slug: string;
  subcategory_slug?: string;
  subcategory?: string;
  title: string;
  price: string;
  short_description: string;
  hero_image?: string; // Local relative image path
  gallery_images?: string[];
  story_content: StoryBlock[];
  specifications: ProductSpecification[];
  has_variants: boolean;
  variants: ProductVariant[];
}

const DEFAULT_SETTINGS_FILENAME = "settings.json";
const DEFAULT_SYNC_DB_FILENAME = "catalog-sync-db.json";

/**
 * Resolves the catalog root folder path.
 */
export function getCatalogRootPath(customPath?: string): string {
  if (customPath) return path.resolve(customPath);
  return path.resolve("./catalog");
}

/**
 * Initializes catalog folders and default JSON configurations if missing.
 */
export async function initCatalogDirectory(customRoot?: string): Promise<AppSettings> {
  const root = getCatalogRootPath(customRoot);
  await fs.ensureDir(root);

  const settingsFile = path.join(root, DEFAULT_SETTINGS_FILENAME);
  const syncDbFile = path.join(root, DEFAULT_SYNC_DB_FILENAME);

  // Default app settings
  let settings: AppSettings = {
    spreadsheetId: "1a977UnW_K7AmV-MDZ-GvDMciCxEwyjtlfeVk2So_wfc",
    driveFolderId: "",
    serviceAccountPath: "./catalog/service-account.json",
    catalogRoot: root,
    customCategories: ["lighting", "plumbing", "hardware", "furniture", "decor", "mirrors", "vanities", "accessories"]
  };

  if (!(await fs.pathExists(settingsFile))) {
    await fs.writeJson(settingsFile, settings, { spaces: 2 });
  } else {
    try {
      const existing = await fs.readJson(settingsFile);
      settings = { ...settings, ...existing, catalogRoot: root };
      if (!settings.customCategories || settings.customCategories.length === 0) {
        settings.customCategories = ["lighting", "plumbing", "hardware", "furniture", "decor", "mirrors", "vanities", "accessories"];
      }
    } catch (e) {
      // Re-write if corrupted
      await fs.writeJson(settingsFile, settings, { spaces: 2 });
    }
  }

  // Ensure service-account.json empty file or template exists as placeholder
  const serviceAcctPath = path.resolve(root, "service-account.json");
  if (!(await fs.pathExists(serviceAcctPath))) {
    await fs.writeJson(serviceAcctPath, {
      type: "service_account",
      project_id: "your-gcp-project",
      private_key_id: "key-id",
      private_key: "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n",
      client_email: "your-service-account@your-gcp-project.iam.gserviceaccount.com",
    }, { spaces: 2 });
  }

  // Sync DB tracking
  if (!(await fs.pathExists(syncDbFile))) {
    const syncDb: SyncDb = { uploads: {} };
    await fs.writeJson(syncDbFile, syncDb, { spaces: 2 });
  }

  return settings;
}

/**
 * Reads App Settings.
 */
export async function getSettings(customRoot?: string): Promise<AppSettings> {
  const root = getCatalogRootPath(customRoot);
  const settingsFile = path.join(root, DEFAULT_SETTINGS_FILENAME);
  
  if (!(await fs.pathExists(settingsFile))) {
    return await initCatalogDirectory(customRoot);
  }
  
  return await fs.readJson(settingsFile);
}

/**
 * Saves App Settings.
 */
export async function saveSettings(settings: Partial<AppSettings>, customRoot?: string): Promise<AppSettings> {
  const root = getCatalogRootPath(customRoot);
  const settingsFile = path.join(root, DEFAULT_SETTINGS_FILENAME);
  
  const current = await getSettings(customRoot);
  const updated = { ...current, ...settings, catalogRoot: root };
  
  await fs.ensureDir(root);
  await fs.writeJson(settingsFile, updated, { spaces: 2 });
  return updated;
}

/**
 * Reads the Sync DB cache.
 */
export async function getSyncDb(customRoot?: string): Promise<SyncDb> {
  const root = getCatalogRootPath(customRoot);
  const syncDbFile = path.join(root, DEFAULT_SYNC_DB_FILENAME);
  
  if (!(await fs.pathExists(syncDbFile))) {
    await initCatalogDirectory(customRoot);
  }
  
  return await fs.readJson(syncDbFile);
}

/**
 * Saves the Sync DB cache.
 */
export async function saveSyncDb(db: SyncDb, customRoot?: string): Promise<void> {
  const root = getCatalogRootPath(customRoot);
  const syncDbFile = path.join(root, DEFAULT_SYNC_DB_FILENAME);
  
  await fs.ensureDir(root);
  await fs.writeJson(syncDbFile, db, { spaces: 2 });
}

/**
 * Calculates MD5 checksum of a file.
 */
export async function calculateFileMd5(filePath: string): Promise<string> {
  if (!(await fs.pathExists(filePath))) return "";
  const buffer = await fs.readFile(filePath);
  return crypto.createHash("md5").update(buffer).digest("hex");
}

/**
 * Sanitizes input to create safe, clean directory slugs.
 */
export function sanitizeSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

/**
 * Compiles a single product's metadata into its local product.csv file.
 * Following the strict storefront column rules!
 */
export async function compileProductToCsv(
  productDir: string,
  product: ProductData,
  syncDb: SyncDb
): Promise<string> {
  const csvHeaders = [
    "id",
    "slug",
    "title",
    "price",
    "short_description",
    "hero_image",
    "gallery_images",
    "story_content",
    "specifications",
    "category_slug",
    "subcategory",
    "has_variants",
    "variant_name",
    "variant_type",
    "variant_value",
    "is_default_variant"
  ];

  // Helper to map a relative path image (like "images/hero.jpg") to Drive public link or fallback
  const getImageUrl = (relPath?: string): string => {
    if (!relPath) return "";
    const entry = syncDb.uploads[relPath];
    return entry ? entry.viewLink : relPath;
  };

  const getGalleryUrls = (relPaths?: string[]): string => {
    if (!relPaths || relPaths.length === 0) return "";
    return relPaths.map(p => getImageUrl(p)).join(",");
  };

  // Convert specifications specs to standard key-value map format
  const specMap: Record<string, string> = {};
  product.specifications.forEach(s => {
    if (s.key && s.value) {
      specMap[s.key] = s.value;
    }
  });

  const storyContentStr = JSON.stringify(product.story_content);
  const specificationsStr = JSON.stringify(specMap);

  const csvRows: string[][] = [];

  const productSubcategory = product.subcategory || product.subcategory_slug || "";

  if (!product.has_variants || product.variants.length === 0) {
    // 1. Single row product with no variants
    csvRows.push([
      product.slug, // id matches slug for standard products
      product.slug,
      product.title,
      product.price,
      product.short_description,
      getImageUrl(product.hero_image),
      getGalleryUrls(product.gallery_images),
      storyContentStr,
      specificationsStr,
      product.category_slug,
      productSubcategory,
      "No",
      "", // variant_name
      "", // variant_type
      "", // variant_value
      "Yes" // Default by standard
    ]);
  } else {
    // 2. Variant product (One row per variant)
    product.variants.forEach(variant => {
      const variantId = `${product.slug}-${variant.slug}`;
      const hasDefault = variant.isDefault ? "Yes" : "No";

      csvRows.push([
        variantId,
        product.slug, // Same slug for all variants
        product.title,
        variant.price || product.price, // Uses variant price or falls back
        product.short_description,
        getImageUrl(variant.heroImage || product.hero_image),
        getGalleryUrls(variant.galleryImages || product.gallery_images),
        storyContentStr,
        specificationsStr,
        product.category_slug,
        productSubcategory,
        "Yes",
        variant.name,
        variant.type,
        variant.value,
        hasDefault
      ]);
    });
  }

  // Parse to clean CSV format
  const csvContent = Papa.unparse({
    fields: csvHeaders,
    data: csvRows,
  });

  const csvFile = path.join(productDir, "product.csv");
  await fs.writeFile(csvFile, csvContent, "utf8");

  return csvFile;
}

/**
 * Saves or updates a product's metadata and generates its product.csv.
 */
export async function saveProduct(
  categorySlug: string,
  productSlug: string,
  product: ProductData,
  customRoot?: string
): Promise<{ productDir: string; csvPath: string }> {
  const root = getCatalogRootPath(customRoot);
  const catSlugSanitized = sanitizeSlug(categorySlug);
  const prodSlugSanitized = sanitizeSlug(productSlug);

  const productDir = path.join(root, catSlugSanitized, prodSlugSanitized);
  await fs.ensureDir(productDir);
  await fs.ensureDir(path.join(productDir, "images"));
  await fs.ensureDir(path.join(productDir, "variants"));

  // Make sure product properties match folder slugs
  product.category_slug = catSlugSanitized;
  product.slug = prodSlugSanitized;

  // Save high-fidelity metadata JSON cache
  const metadataFile = path.join(productDir, "product-metadata.json");
  await fs.writeJson(metadataFile, product, { spaces: 2 });

  // Generate product.csv inside folder
  const syncDb = await getSyncDb(customRoot);
  const csvPath = await compileProductToCsv(productDir, product, syncDb);

  return { productDir, csvPath };
}

/**
 * Reads a single product's metadata by category and product slug.
 */
export async function getProduct(
  categorySlug: string,
  productSlug: string,
  customRoot?: string
): Promise<ProductData | null> {
  const root = getCatalogRootPath(customRoot);
  const metadataFile = path.join(root, categorySlug, productSlug, "product-metadata.json");
  
  if (!(await fs.pathExists(metadataFile))) {
    return null;
  }
  
  return await fs.readJson(metadataFile);
}

/**
 * Deletes a product directory.
 */
export async function deleteProduct(
  categorySlug: string,
  productSlug: string,
  customRoot?: string
): Promise<void> {
  const root = getCatalogRootPath(customRoot);
  const productDir = path.join(root, categorySlug, productSlug);
  
  if (await fs.pathExists(productDir)) {
    await fs.remove(productDir);
  }
}

/**
 * Scans local folders and returns the entire index of products, categories, and sync logs.
 */
export async function scanLocalCatalog(customRoot?: string) {
  const root = getCatalogRootPath(customRoot);
  await initCatalogDirectory(customRoot);
  
  const categories: string[] = [];
  const products: ProductData[] = [];
  
  const dirContents = await fs.readdir(root);
  
  for (const item of dirContents) {
    const itemPath = path.join(root, item);
    const stat = await fs.stat(itemPath);
    
    // Ignore reserved json databases or dotfolders, only categories are normal subfolders
    if (stat.isDirectory() && !item.startsWith(".") && item !== "images") {
      categories.push(item);
      
      const prodContents = await fs.readdir(itemPath);
      for (const pItem of prodContents) {
        const pPath = path.join(itemPath, pItem);
        const pStat = await fs.stat(pPath);
        
        if (pStat.isDirectory()) {
          const metaJsonPath = path.join(pPath, "product-metadata.json");
          if (await fs.pathExists(metaJsonPath)) {
            try {
              const meta: ProductData = await fs.readJson(metaJsonPath);
              products.push(meta);
            } catch (err) {
              console.error(`Error reading metadata at ${metaJsonPath}:`, err);
            }
          }
        }
      }
    }
  }
  
  const syncDb = await getSyncDb(customRoot);
  
  return {
    categories,
    products,
    syncDb,
  };
}
