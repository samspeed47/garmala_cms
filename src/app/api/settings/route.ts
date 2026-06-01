import { NextResponse } from "next/server";
import { getSettings, saveSettings } from "@/lib/catalog";
import { testGwsConnection } from "@/lib/gws";

export async function GET() {
  try {
    const settings = await getSettings();
    
    // Check credentials connection health in real-time
    const connectionTest = await testGwsConnection(
      settings.serviceAccountPath,
      settings.spreadsheetId
    );

    return NextResponse.json({
      settings,
      connection: {
        success: connectionTest.success,
        title: connectionTest.success ? connectionTest.title : null,
        sheets: connectionTest.success ? connectionTest.sheets : [],
        error: !connectionTest.success ? connectionTest.error : null
      }
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to fetch settings" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const updatedSettings = await saveSettings(body);
    
    // Test the newly saved credentials immediately
    const connectionTest = await testGwsConnection(
      updatedSettings.serviceAccountPath,
      updatedSettings.spreadsheetId
    );

    return NextResponse.json({
      settings: updatedSettings,
      connection: {
        success: connectionTest.success,
        title: connectionTest.success ? connectionTest.title : null,
        sheets: connectionTest.success ? connectionTest.sheets : [],
        error: !connectionTest.success ? connectionTest.error : null
      }
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to save settings" },
      { status: 500 }
    );
  }
}
