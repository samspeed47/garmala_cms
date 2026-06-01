import { NextResponse } from "next/server";
import {
  scanLocalCatalog,
  getProduct,
  saveProduct,
  deleteProduct,
  ProductData,
  sanitizeSlug
} from "@/lib/catalog";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const product = searchParams.get("product");

    if (category && product) {
      // Fetch single product metadata
      const singleProduct = await getProduct(category, product);
      if (!singleProduct) {
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
      }
      return NextResponse.json(singleProduct);
    }

    // Otherwise, scan the whole local catalog directory
    const catalog = await scanLocalCatalog();
    return NextResponse.json(catalog);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to scan catalog" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ProductData;
    
    if (!body.title || !body.category_slug) {
      return NextResponse.json(
        { error: "Product title and category slug are required." },
        { status: 400 }
      );
    }

    // Auto sanitize and slugify
    const categorySlug = sanitizeSlug(body.category_slug);
    const productSlug = body.slug ? sanitizeSlug(body.slug) : sanitizeSlug(body.title);

    // Prepare updated structure
    const productData: ProductData = {
      ...body,
      slug: productSlug,
      category_slug: categorySlug,
      id: body.id || productSlug,
      has_variants: body.variants && body.variants.length > 0,
      variants: body.variants || []
    };

    // Save and re-compile CSV
    const result = await saveProduct(categorySlug, productSlug, productData);

    return NextResponse.json({
      success: true,
      product: productData,
      productDir: result.productDir,
      csvPath: result.csvPath
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to save product" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const product = searchParams.get("product");

    if (!category || !product) {
      return NextResponse.json(
        { error: "Category slug and product slug are required for deletion." },
        { status: 400 }
      );
    }

    await deleteProduct(category, product);

    return NextResponse.json({
      success: true,
      message: `Product ${product} in category ${category} deleted successfully.`
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to delete product" },
      { status: 500 }
    );
  }
}
