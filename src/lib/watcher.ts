import chokidar, { FSWatcher } from "chokidar";
import path from "path";
import fs from "fs-extra";
import {
  getSettings,
  getSyncDb,
  saveSyncDb,
  calculateFileMd5,
  getProduct,
  saveProduct,
  sanitizeSlug
} from "./catalog";
import {
  getOrCreateDriveFolder,
  uploadImageToDrive
} from "./gws";

let watcherInstance: FSWatcher | null = null;

/**
 * Starts a background watcher on the local catalog directory to auto-sync new images to Drive.
 */
export async function startCatalogWatcher(
  onLog: (msg: string) => void,
  customRoot?: string
) {
  if (watcherInstance) {
    onLog("Watcher already running. Skipping duplicate initialization.");
    return;
  }

  const settings = await getSettings(customRoot);
  const catalogRoot = settings.catalogRoot;
  const serviceAccount = settings.serviceAccountPath;
  const masterDriveFolderId = settings.driveFolderId;

  if (!fs.existsSync(catalogRoot)) {
    onLog(`[WATCHER ERROR] Catalog root folder does not exist at: ${catalogRoot}. Watcher cancelled.`);
    return;
  }

  onLog(`[WATCHER] Initializing filesystem watcher on: ${catalogRoot}...`);

  // We want to watch /catalog/[category]/[product]/images/* and variant image folders
  // Watch pattern matches all images folders nested in products
  const watchPattern = path.join(catalogRoot, "*", "*", "images", "**", "*");

  watcherInstance = chokidar.watch(watchPattern, {
    ignored: /(^|[\/\\])\../, // ignore dotfiles
    persistent: true,
    ignoreInitial: true, // skip existing files at start, they are synced via full sync
    awaitWriteFinish: {
      stabilityThreshold: 2000, // Wait 2s to make sure copy is fully finished
      pollInterval: 100
    }
  });

  watcherInstance.on("add", async (filePath) => {
    onLog(`[WATCHER DETECT] New file added: ${path.relative(catalogRoot, filePath)}`);
    await handleWatchedImageChange(filePath, onLog, customRoot);
  });

  watcherInstance.on("change", async (filePath) => {
    onLog(`[WATCHER DETECT] File modified: ${path.relative(catalogRoot, filePath)}`);
    await handleWatchedImageChange(filePath, onLog, customRoot);
  });

  onLog(`[WATCHER SUCCESS] Background watcher actively monitoring catalog images!`);
}

/**
 * Stops the chokidar filesystem watcher.
 */
export async function stopCatalogWatcher(onLog: (msg: string) => void) {
  if (watcherInstance) {
    await watcherInstance.close();
    watcherInstance = null;
    onLog("[WATCHER] Closed filesystem watcher.");
  }
}

/**
 * Handles background syncing of an individual added/modified image file.
 */
async function handleWatchedImageChange(
  filePath: string,
  onLog: (msg: string) => void,
  customRoot?: string
) {
  try {
    const settings = await getSettings(customRoot);
    const catalogRoot = settings.catalogRoot;
    const serviceAccount = settings.serviceAccountPath;
    const masterDriveFolderId = settings.driveFolderId;

    // Retrieve relative path from catalog root
    const relPath = path.relative(catalogRoot, filePath);
    // Path structure: [category-slug]/[product-slug]/images/... or variants/...
    const pathParts = relPath.split(path.sep);

    if (pathParts.length < 4) {
      // Not nested inside product images path
      return;
    }

    const categorySlug = sanitizeSlug(pathParts[0]);
    const productSlug = sanitizeSlug(pathParts[1]);

    onLog(`[WATCHER SYNC] Auto-syncing image for product: ${productSlug} in ${categorySlug}...`);

    // Calculate image MD5 hash
    const md5 = await calculateFileMd5(filePath);
    
    // Check Sync DB Cache
    const syncDb = await getSyncDb(customRoot);
    const cached = syncDb.uploads[relPath];
    if (cached && cached.md5 === md5) {
      onLog(`[WATCHER SKIPPED] Image ${relPath} already uploaded and identical.`);
      return;
    }

    // Resolve or create product folder in Google Drive
    const productDriveFolderId = await getOrCreateDriveFolder(
      serviceAccount,
      `product-${productSlug}`,
      masterDriveFolderId || undefined
    );

    // Upload to Drive
    const fileName = path.basename(filePath);
    onLog(`[WATCHER UPLOAD] Uploading ${fileName} to Drive...`);
    const uploadRes = await uploadImageToDrive(
      serviceAccount,
      filePath,
      fileName,
      productDriveFolderId
    );

    // Cache the upload details
    syncDb.uploads[relPath] = {
      fileId: uploadRes.fileId,
      viewLink: uploadRes.viewLink,
      md5,
      uploadedAt: new Date().toISOString()
    };
    await saveSyncDb(syncDb, customRoot);
    onLog(`[WATCHER SUCCESS] Auto-uploaded ${fileName}. Shareable Link: ${uploadRes.viewLink}`);

    // Update product JSON and compile CSV with new view link
    const product = await getProduct(categorySlug, productSlug, customRoot);
    if (product) {
      onLog(`[WATCHER CSV] Regenerating product.csv for ${productSlug}...`);
      await saveProduct(categorySlug, productSlug, product, customRoot);
      onLog(`[WATCHER CSV SUCCESS] local product.csv updated for ${productSlug}. Ready for full Sheet sync.`);
    }
  } catch (err: any) {
    onLog(`[WATCHER ERROR] Failed to auto-sync image: ${err.message}`);
  }
}
