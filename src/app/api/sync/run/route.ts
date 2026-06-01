import { NextResponse } from "next/server";
import { runFullCatalogSync } from "@/lib/sync";
import { startCatalogWatcher, stopCatalogWatcher } from "@/lib/watcher";
import { logsStore } from "@/lib/logs";

// Simple module-level state tracking
let isSyncActive = false;
let isWatcherActive = false;

export async function GET() {
  try {
    return NextResponse.json({
      isSyncing: isSyncActive,
      isWatcherRunning: isWatcherActive,
      logs: logsStore.getLogs()
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to fetch sync status" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body.action || "sync";

    if (action === "watcher-start") {
      if (isWatcherActive) {
        return NextResponse.json({ success: true, message: "Watcher already running." });
      }
      
      await startCatalogWatcher((msg) => {
        logsStore.addLog(`[Watcher] ${msg}`);
      });
      isWatcherActive = true;
      
      logsStore.addLog("Background Image Watcher Enabled.");
      return NextResponse.json({
        success: true,
        isWatcherRunning: isWatcherActive,
        message: "Background image watcher enabled successfully."
      });
    }

    if (action === "watcher-stop") {
      if (!isWatcherActive) {
        return NextResponse.json({ success: true, message: "Watcher not running." });
      }
      
      await stopCatalogWatcher((msg) => {
        logsStore.addLog(`[Watcher] ${msg}`);
      });
      isWatcherActive = false;
      
      logsStore.addLog("Background Image Watcher Disabled.");
      return NextResponse.json({
        success: true,
        isWatcherRunning: isWatcherActive,
        message: "Background image watcher disabled successfully."
      });
    }

    // Default: Trigger Full Catalog & Google Cloud Sync
    if (isSyncActive) {
      return NextResponse.json(
        { error: "A synchronization run is already actively running." },
        { status: 400 }
      );
    }

    // Trigger in the background
    isSyncActive = true;
    logsStore.clearLogs();
    logsStore.addLog("Manual Synchronization Triggered via Control Console.");

    // Fire-and-forget sync process to prevent route timeouts
    (async () => {
      try {
        const result = await runFullCatalogSync((msg) => {
          logsStore.addLog(msg);
        });
        
        logsStore.addLog("--------------------------------------------------");
        logsStore.addLog(`Sync Run Successful! Synced Categories: ${result.categoriesSyncedCount}, Images Uploaded: ${result.uploaded}, Skipped: ${result.cached}`);
        logsStore.addLog("--------------------------------------------------");
      } catch (err: any) {
        logsStore.addLog(`[SYNC CRITICAL ERROR] Run Failed: ${err.message || err}`);
      } finally {
        isSyncActive = false;
      }
    })();

    return NextResponse.json({
      success: true,
      isSyncing: isSyncActive,
      message: "Sync session started in background. Monitor logs for updates."
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to process sync trigger" },
      { status: 500 }
    );
  }
}
