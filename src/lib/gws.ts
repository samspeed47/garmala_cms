import { google } from "googleapis";
import fs from "fs-extra";
import path from "path";

// Scope requirements for sheets and drive
const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/drive.file"
];

/**
 * Instantiates the JWT Google Auth client using a local Service Account JSON file.
 */
export async function getGoogleAuth(serviceAccountPath: string) {
  const resolvedPath = path.resolve(serviceAccountPath);
  
  if (!(await fs.pathExists(resolvedPath))) {
    throw new Error(`Google Service Account credentials file not found at: ${resolvedPath}. Please place your service-account.json there.`);
  }

  const credentials = await fs.readJson(resolvedPath);
  
  const auth = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: SCOPES
  });

  return auth;
}

/**
 * Tests connection to Google Sheets and Drive.
 * Returns information about the service account and spreadsheet if successful.
 */
export async function testGwsConnection(serviceAccountPath: string, spreadsheetId: string) {
  try {
    const auth = await getGoogleAuth(serviceAccountPath);
    const sheets = google.sheets({ version: "v4", auth });
    
    // Attempt to read the spreadsheet metadata
    const response = await sheets.spreadsheets.get({
      spreadsheetId,
      fields: "properties.title,sheets.properties",
    });

    const sheetsList = response.data.sheets?.map(s => ({
      title: s.properties?.title,
      sheetId: s.properties?.sheetId,
    })) || [];

    return {
      success: true,
      title: response.data.properties?.title || "Unnamed Spreadsheet",
      sheets: sheetsList,
    };
  } catch (error: any) {
    console.error("GWS Connection Test Failed:", error);
    return {
      success: false,
      error: error.message || "Unknown API connection error",
    };
  }
}

/**
 * Reads the index "Categories" sheet (which is tab GID 0, usually named 'Categories')
 * and returns a map of category_slug -> sheet_gid.
 */
export async function getCategoryTabMap(serviceAccountPath: string, spreadsheetId: string): Promise<Record<string, number>> {
  const auth = await getGoogleAuth(serviceAccountPath);
  const sheets = google.sheets({ version: "v4", auth });

  // Get sheet structure first to find GID 0 sheet title (usually 'Categories')
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const firstSheetTitle = meta.data.sheets?.[0]?.properties?.title || "Categories";

  // Read GID 0
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${firstSheetTitle}'!A:B`, // Expecting Column A: slug, Column B: gid
  });

  const rows = response.data.values || [];
  const map: Record<string, number> = {};

  // Skip header row
  for (let i = 1; i < rows.length; i++) {
    const slug = rows[i][0];
    const gidStr = rows[i][1];
    if (slug && gidStr) {
      map[slug.trim().toLowerCase()] = parseInt(gidStr.trim(), 10);
    }
  }

  return map;
}

/**
 * Resolves the tab name for a given GID in the spreadsheet.
 */
export async function getTabNameByGid(serviceAccountPath: string, spreadsheetId: string, gid: number): Promise<string> {
  const auth = await getGoogleAuth(serviceAccountPath);
  const sheets = google.sheets({ version: "v4", auth });
  
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const matchingSheet = meta.data.sheets?.find(s => s.properties?.sheetId === gid);
  
  if (!matchingSheet || !matchingSheet.properties?.title) {
    throw new Error(`Sheet tab GID ${gid} not found in the spreadsheet.`);
  }
  
  return matchingSheet.properties.title;
}

/**
 * Updates/Overwrites data on a specific sheet tab GID, preserving the header on row 1.
 */
export async function overwriteSheetTab(
  serviceAccountPath: string,
  spreadsheetId: string,
  gid: number,
  headers: string[],
  rows: string[][]
) {
  const auth = await getGoogleAuth(serviceAccountPath);
  const sheets = google.sheets({ version: "v4", auth });
  
  // Resolve tab name first
  const tabName = await getTabNameByGid(serviceAccountPath, spreadsheetId, gid);
  
  // 1. Clear existing sheet values in the tab entirely (excluding the header row)
  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `'${tabName}'!A2:Z1000`, // Safe clear range
  });

  // 2. Put headers on row 1 (in case sheet is empty or headers need alignment)
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${tabName}'!A1:Z1`,
    valueInputOption: "RAW",
    requestBody: {
      values: [headers],
    },
  });

  // 3. Write compiled rows starting at A2
  if (rows.length > 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${tabName}'!A2`,
      valueInputOption: "RAW",
      requestBody: {
        values: rows,
      },
    });
  }

  return { success: true, tabName, rowsWritten: rows.length };
}

/**
 * Assures a folder exists in Google Drive, under a specific parent folder ID.
 * Returns the folder ID.
 */
export async function getOrCreateDriveFolder(
  serviceAccountPath: string,
  folderName: string,
  parentFolderId?: string
): Promise<string> {
  const auth = await getGoogleAuth(serviceAccountPath);
  const drive = google.drive({ version: "v3", auth });

  let query = `mimeType = 'application/vnd.google-apps.folder' and name = '${folderName}' and trashed = false`;
  if (parentFolderId) {
    query += ` and '${parentFolderId}' in parents`;
  }

  const response = await drive.files.list({
    q: query,
    fields: "files(id)",
    spaces: "drive",
  });

  const files = response.data.files || [];
  if (files.length > 0 && files[0].id) {
    return files[0].id;
  }

  // Create folder
  const metadata: any = {
    name: folderName,
    mimeType: "application/vnd.google-apps.folder",
  };
  if (parentFolderId) {
    metadata.parents = [parentFolderId];
  }

  const newFolder = await drive.files.create({
    requestBody: metadata,
    fields: "id",
  });

  if (!newFolder.data.id) {
    throw new Error(`Failed to create Google Drive folder: ${folderName}`);
  }

  return newFolder.data.id;
}

/**
 * Uploads a local file to a Google Drive folder, shares it publicly, and returns the direct view link.
 */
export async function uploadImageToDrive(
  serviceAccountPath: string,
  localFilePath: string,
  targetFileName: string,
  parentFolderId?: string
): Promise<{ fileId: string; viewLink: string }> {
  const auth = await getGoogleAuth(serviceAccountPath);
  const drive = google.drive({ version: "v3", auth });

  if (!(await fs.pathExists(localFilePath))) {
    throw new Error(`Local file not found for upload: ${localFilePath}`);
  }

  // Check if file already exists in this folder to overwrite it (avoid duplicating images)
  let existingFileId: string | null = null;
  if (parentFolderId) {
    const listRes = await drive.files.list({
      q: `name = '${targetFileName}' and '${parentFolderId}' in parents and trashed = false`,
      fields: "files(id)",
    });
    if (listRes.data.files && listRes.data.files.length > 0) {
      existingFileId = listRes.data.files[0].id || null;
    }
  }

  const media = {
    mimeType: "image/jpeg", // Defaults to JPEG, Papaparse handles parsing types
    body: fs.createReadStream(localFilePath),
  };

  let fileId = "";
  if (existingFileId) {
    // Update existing file content
    await drive.files.update({
      fileId: existingFileId,
      media,
    });
    fileId = existingFileId;
  } else {
    // Create new file
    const metadata: any = {
      name: targetFileName,
    };
    if (parentFolderId) {
      metadata.parents = [parentFolderId];
    }
    const createRes = await drive.files.create({
      requestBody: metadata,
      media,
      fields: "id",
    });
    fileId = createRes.data.id || "";
  }

  if (!fileId) {
    throw new Error("Failed to upload image file to Google Drive.");
  }

  // Set file permissions to public viewer (anyone with link can view)
  try {
    await drive.permissions.create({
      fileId,
      requestBody: {
        role: "reader",
        type: "anyone",
      },
    });
  } catch (err) {
    console.warn("Failed to set public reader permission on Drive file:", err);
  }

  // Format the direct viewable image link
  const viewLink = `https://drive.google.com/uc?export=view&id=${fileId}`;

  return { fileId, viewLink };
}
