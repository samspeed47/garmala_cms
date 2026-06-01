import path from "path";
import fs from "fs-extra";
import Papa from "papaparse";
import {
  getSettings,
  getSyncDb,
  saveSyncDb,
  scanLocalCatalog,
  calculateFileMd5,
  saveProduct,
  ProductData,
  SyncDb
} from "./catalog";
import {
  getOrCreateDriveFolder,
  uploadImageToDrive,
  getCategoryTabMap,
  overwriteSheetTab
} from "./gws";

/**
 * Synchronizes local images to Google Drive, updates catalog database JSON, 
 * recompiles local CSV files, and overwrites the active Google Sheets tabs.
 */
export async function runFullCatalogSync(
  onLog: (msg: string) => void,
  customRoot?: string
) {
  onLog("Initializing Full Synchronization Sequence...");
  
  // 1. Load Settings
  const settings = await getSettings(customRoot);
  const catalogRoot = settings.catalogRoot;
  const serviceAccount = settings.serviceAccountPath;
  const spreadsheetId = settings.spreadsheetId;
  const masterDriveFolderId = settings.driveFolderId;

  onLog(`Settings Loaded: Root=${catalogRoot}, Sheet=${spreadsheetId}`);
  
  if (!fs.existsSync(serviceAccount)) {
    throw new Error(`Google service-account.json credentials are missing at: ${serviceAccount}`);
  }

  // 2. Scan Local filesystem Catalog
  onLog("Scanning local catalog folder structure...");
  const catalog = await scanLocalCatalog(customRoot);
  const products = catalog.products;
  const syncDb = catalog.syncDb;

  onLog(`Scan Complete: Found ${catalog.categories.length} categories and ${products.length} products locally.`);

  // Ensure master asset folder exists in Google Drive
  let parentFolderId = masterDriveFolderId || undefined;
  if (!parentFolderId) {
    onLog("Master Drive Folder ID not provided. Assuring master 'Garmala Store Assets' folder exists...");
    try {
      parentFolderId = await getOrCreateDriveFolder(serviceAccount, "Garmala Store Assets");
      onLog(`Master Drive Folder resolved in Google Drive: ID=${parentFolderId}`);
      // Save it so we don't have to query again
      settings.driveFolderId = parentFolderId;
      await fs.writeJson(path.join(catalogRoot, "settings.json"), settings, { spaces: 2 });
    } catch (err: any) {
      onLog(`Warning: Failed to create/resolve master Drive folder: ${err.message}. Saving in root Drive.`);
    }
  }

  // 3. Process image uploads for each product (and variants)
  onLog("Starting Asset Upload Scan (Local -> Google Drive)...");
  let imagesUploadedCount = 0;
  let imagesSkippedCount = 0;

  for (const product of products) {
    const productSlug = product.slug;
    const catSlug = product.category_slug;
    const productDir = path.join(catalogRoot, catSlug, productSlug);

    // Resolve or Create Product folder in Google Drive
    let productDriveFolderId: string | undefined;
    try {
      productDriveFolderId = await getOrCreateDriveFolder(
        serviceAccount,
        `product-${productSlug}`,
        parentFolderId
      );
    } catch (err: any) {
      onLog(`Error creating Drive folder for product ${productSlug}: ${err.message}. Skipping its images.`);
      continue;
    }

    // Helper to upload single image and update local relative mapping in cache
    const processImage = async (imgRelPath: string): Promise<string> => {
      const fullPath = path.join(catalogRoot, imgRelPath);
      if (!(await fs.pathExists(fullPath))) {
        return "";
      }

      // 1. Calculate MD5 hash
      const md5 = await calculateFileMd5(fullPath);
      
      // 2. Check if hash exists in cache
      const cached = syncDb.uploads[imgRelPath];
      if (cached && cached.md5 === md5) {
        imagesSkippedCount++;
        return cached.viewLink; // Use public Drive link
      }

      // 3. If new or modified, upload to Drive
      onLog(`[UPLOAD] Detected new/modified image: ${imgRelPath}. Syncing to Drive...`);
      try {
        const fileName = path.basename(fullPath);
        const uploadRes = await uploadImageToDrive(
          serviceAccount,
          fullPath,
          fileName,
          productDriveFolderId
        );

        // Update Sync DB
        syncDb.uploads[imgRelPath] = {
          fileId: uploadRes.fileId,
          viewLink: uploadRes.viewLink,
          md5,
          uploadedAt: new Date().toISOString()
        };

        imagesUploadedCount++;
        onLog(`[SUCCESS] Uploaded ${fileName}. Shareable Link: ${uploadRes.viewLink}`);
        return uploadRes.viewLink;
      } catch (err: any) {
        onLog(`[ERROR] Failed to upload ${imgRelPath}: ${err.message}`);
        return "";
      }
    };

    // Main product hero image
    if (product.hero_image) {
      await processImage(product.hero_image);
    }

    // Main product gallery
    if (product.gallery_images && product.gallery_images.length > 0) {
      for (const img of product.gallery_images) {
        await processImage(img);
      }
    }

    // Variant images
    if (product.has_variants && product.variants.length > 0) {
      for (const variant of product.variants) {
        if (variant.heroImage) {
          await processImage(variant.heroImage);
        }
        if (variant.galleryImages && variant.galleryImages.length > 0) {
          for (const img of variant.galleryImages) {
            await processImage(img);
          }
        }
      }
    }

    // Re-compile local JSON metadata & regenerate CSV inside product directory
    // This updates the local CSV with the newly upload Drive URLs!
    await saveProduct(catSlug, productSlug, product, customRoot);
  }

  // Save the updated Sync DB to disk
  await saveSyncDb(syncDb, customRoot);
  onLog(`Asset Synchronization Done! Uploaded: ${imagesUploadedCount}, Skipped/Cached: ${imagesSkippedCount}`);

  // 4. Combine all individual CSVs into memory and group by category
  onLog("Compiling individual CSV files across the local directories...");
  const compiledRowsByCategory: Record<string, string[][]> = {};
  let headerRow: string[] = [];

  for (const product of products) {
    const csvFile = path.join(catalogRoot, product.category_slug, product.slug, "product.csv");
    if (await fs.pathExists(csvFile)) {
      const fileContent = await fs.readFile(csvFile, "utf8");
      const parsed = Papa.parse(fileContent, { header: false });
      
      const rows = parsed.data as string[][];
      if (rows.length > 0) {
        // First ever parsed file sets our CSV Headers
        if (headerRow.length === 0) {
          headerRow = rows[0]; // First row is the header
        }

        // Add subsequent rows (data rows, skipping header)
        if (!compiledRowsByCategory[product.category_slug]) {
          compiledRowsByCategory[product.category_slug] = [];
        }

        for (let i = 1; i < rows.length; i++) {
          // Verify that row contains valid data (not empty line)
          if (rows[i].length >= headerRow.length) {
            compiledRowsByCategory[product.category_slug].push(rows[i]);
          }
        }
      }
    }
  }

  // 5. Connect to Google Sheets and Overwrite Master tab (GID 0)
  onLog("Connecting to Google Sheets API to write to GID 0 (Master Tab)...");
  try {
    const allRows: string[][] = [];
    for (const [catSlug, rows] of Object.entries(compiledRowsByCategory)) {
      allRows.push(...rows);
    }

    onLog(`[SYNC] Syncing all products with GID 0 (Master Tab) containing ${allRows.length} total rows...`);
    try {
      const result = await overwriteSheetTab(
        serviceAccount,
        spreadsheetId,
        0, // Write directly to GID 0 (First sheet tab)
        headerRow,
        allRows
      );
      onLog(`[SUCCESS] Overwrote master sheet tab '${result.tabName}' (GID 0) with ${result.rowsWritten} items.`);
    } catch (err: any) {
      onLog(`[ERROR] Sheet update failed for GID 0: ${err.message}`);
      throw err;
    }
  } catch (err: any) {
    onLog(`[CRITICAL] Sheet Sync Failed for Master Tab GID 0: ${err.message}`);
    throw err;
  }

  onLog("Catalog Sync Sequence Complete! Google Sheet and Drive are up-to-date.");
  return {
    success: true,
    uploaded: imagesUploadedCount,
    cached: imagesSkippedCount,
    categoriesSyncedCount: Object.keys(compiledRowsByCategory).length
  };
}
