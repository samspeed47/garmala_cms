import { NextResponse } from "next/server";
import fs from "fs-extra";
import path from "path";
import { getCatalogRootPath, sanitizeSlug } from "@/lib/catalog";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;
    const category = formData.get("category") as string;
    const product = formData.get("product") as string;
    const uploadType = (formData.get("type") as string) || "hero"; // "hero", "gallery", or "variant"
    const variantSlug = formData.get("variantSlug") as string;

    if (!file || !category || !product) {
      return NextResponse.json(
        { error: "File, category slug, and product slug are required." },
        { status: 400 }
      );
    }

    const root = getCatalogRootPath();
    const catSlug = sanitizeSlug(category);
    const prodSlug = sanitizeSlug(product);

    // Determine target directory
    let targetDir = path.join(root, catSlug, prodSlug, "images");
    if (uploadType === "variant" && variantSlug) {
      const varSlug = sanitizeSlug(variantSlug);
      targetDir = path.join(root, catSlug, prodSlug, "variants", varSlug, "images");
    }

    await fs.ensureDir(targetDir);

    // Determine filename
    let targetFileName = file.name;
    const ext = path.extname(file.name).toLowerCase() || ".jpg";
    
    if (uploadType === "hero") {
      targetFileName = `hero${ext}`;
    } else if (uploadType === "variant") {
      targetFileName = `hero${ext}`; // Each variant has its own folder, so hero.jpg inside it is perfect
    } else {
      // For gallery, assign a unique timestamp or incrementing ID to prevent overwrites
      targetFileName = `gallery_${Date.now()}${ext}`;
    }

    const targetFilePath = path.join(targetDir, targetFileName);

    // Read file buffer and write to local disk
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(targetFilePath, buffer);

    // Generate the path relative to catalog root to save in JSON metadata
    // We replace path backslashes with forward slashes for clean relative paths
    const fullRoot = getCatalogRootPath();
    const relativePath = path.relative(fullRoot, targetFilePath).replace(/\\/g, "/");

    return NextResponse.json({
      success: true,
      relativePath,
      fileName: targetFileName,
      sizeBytes: buffer.length
    });
  } catch (error: any) {
    console.error("Media Upload Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload image file" },
      { status: 500 }
    );
  }
}
