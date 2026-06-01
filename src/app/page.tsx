"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Plus,
  Trash2,
  Edit3,
  RefreshCw,
  Settings,
  Database,
  Layers,
  Activity,
  CheckCircle2,
  XCircle,
  Play,
  Square,
  Upload,
  ArrowRight,
  FileText,
  Sliders,
  PlusCircle,
  Folder,
  Eye,
  FileSpreadsheet,
  X
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export default function CatalogSyncStudio() {
  // Navigation tabs state
  const [activeTab, setActiveTab] = useState<"dashboard" | "editor" | "sync" | "settings">("dashboard");

  // Local catalog data state
  const [categories, setCategories] = useState<string[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [syncDb, setSyncDb] = useState<any>({ uploads: {} });
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Connection settings state
  const [settings, setSettings] = useState({
    spreadsheetId: "1a977UnW_K7AmV-MDZ-GvDMciCxEwyjtlfeVk2So_wfc",
    driveFolderId: "",
    serviceAccountPath: "./catalog/service-account.json",
    catalogRoot: "",
    customCategories: [] as string[]
  });
  const [newCategoryInput, setNewCategoryInput] = useState("");
  const [connectionStatus, setConnectionStatus] = useState({
    success: false,
    title: "",
    sheets: [] as any[],
    error: "" as string | null
  });
  const [loadingSettings, setLoadingSettings] = useState(true);

  // Product Editor form states
  const [editingProduct, setEditingProduct] = useState<any | null>(null); // Null means "New Product"
  const [prodTitle, setProdTitle] = useState("");
  const [prodSlug, setProdSlug] = useState("");
  const [prodCategory, setProdCategory] = useState("lighting");
  const [prodSubcategory, setProdSubcategory] = useState("");
  const [prodPrice, setProdPrice] = useState("PKR ");
  const [prodDescription, setProdDescription] = useState("");
  const [prodHeroImage, setProdHeroImage] = useState("");
  const [prodGalleryImages, setProdGalleryImages] = useState<string[]>([]);
  
  // Specifications state
  const [specs, setSpecs] = useState<{ key: string; value: string }[]>([]);
  const [newSpecKey, setNewSpecKey] = useState("");
  const [newSpecValue, setNewSpecValue] = useState("");

  // Story Blocks state
  const [storyBlocks, setStoryBlocks] = useState<{ type: string; content: string }[]>([]);
  const [newBlockType, setNewBlockType] = useState<"text" | "quote" | "list">("text");
  const [newBlockContent, setNewBlockContent] = useState("");

  // Variants state
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<any[]>([]);
  const [newVariantName, setNewVariantName] = useState("");
  const [newVariantType, setNewVariantType] = useState<"Color" | "Size" | "Material">("Color");
  const [newVariantValue, setNewVariantValue] = useState("");
  const [newVariantPrice, setNewVariantPrice] = useState("PKR ");
  const [newVariantIsDefault, setNewVariantIsDefault] = useState(false);
  const [newVariantHero, setNewVariantHero] = useState("");

  // Sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [isWatcherRunning, setIsWatcherRunning] = useState(false);
  const [syncLogs, setSyncLogs] = useState<{ timestamp: string; message: string }[]>([]);
  const [pollingLogs, setPollingLogs] = useState(false);

  // Terminal scroll reference
  const terminalEndRef = useRef<HTMLDivElement>(null);

  // File upload state triggers
  const [uploadingFile, setUploadingFile] = useState(false);

  // Load all initial state
  useEffect(() => {
    fetchSettings();
    fetchCatalog();
    checkSyncStatus();
    
    // Set up rapid status poller for active watcher logs
    const interval = setInterval(pollLogsOnly, 3500);
    return () => clearInterval(interval);
  }, []);

  // Auto-scroll terminal to bottom when logs update
  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [syncLogs]);

  const fetchCatalog = async () => {
    setLoadingCatalog(true);
    try {
      const res = await fetch("/api/products");
      const data = await res.json();
      if (res.ok) {
        setCategories(data.categories || []);
        setProducts(data.products || []);
        setSyncDb(data.syncDb || { uploads: {} });
      }
    } catch (e) {
      console.error("Failed to load catalog data", e);
    } finally {
      setLoadingCatalog(false);
    }
  };

  const fetchSettings = async () => {
    setLoadingSettings(true);
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (res.ok) {
        setSettings({
          ...data.settings,
          customCategories: data.settings.customCategories || []
        });
        setConnectionStatus(data.connection);
      }
    } catch (e) {
      console.error("Failed to load settings data", e);
    } finally {
      setLoadingSettings(false);
    }
  };

  const saveSettingsHandler = async () => {
    setLoadingSettings(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings)
      });
      const data = await res.json();
      if (res.ok) {
        setSettings(data.settings);
        setConnectionStatus(data.connection);
        alert("Settings saved successfully and Google credentials validated!");
      } else {
        alert("Error saving settings: " + data.error);
      }
    } catch (e: any) {
      alert("Failed to save settings: " + e.message);
    } finally {
      setLoadingSettings(false);
    }
  };

  const handleAddCategory = () => {
    if (!newCategoryInput.trim()) return;
    const catSanitized = newCategoryInput.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
    
    if (settings.customCategories?.includes(catSanitized)) {
      alert("Category already exists!");
      return;
    }
    
    const updatedCats = [...(settings.customCategories || []), catSanitized];
    setSettings({
      ...settings,
      customCategories: updatedCats
    });
    setNewCategoryInput("");
  };

  const handleRemoveCategory = (catToRemove: string) => {
    const updatedCats = (settings.customCategories || []).filter(c => c !== catToRemove);
    setSettings({
      ...settings,
      customCategories: updatedCats
    });
  };

  const checkSyncStatus = async () => {
    try {
      const res = await fetch("/api/sync/run");
      const data = await res.json();
      if (res.ok) {
        setIsSyncing(data.isSyncing);
        setIsWatcherRunning(data.isWatcherRunning);
        setSyncLogs(data.logs || []);
      }
    } catch (e) {
      console.error("Error checking sync status", e);
    }
  };

  const pollLogsOnly = async () => {
    try {
      const res = await fetch("/api/sync/run");
      const data = await res.json();
      if (res.ok) {
        setSyncLogs(data.logs || []);
        setIsSyncing(data.isSyncing);
        setIsWatcherRunning(data.isWatcherRunning);
      }
    } catch (e) {
      console.error("Error polling logs", e);
    }
  };

  // Triggers background Chokidar Watcher
  const toggleWatcher = async () => {
    try {
      const action = isWatcherRunning ? "watcher-stop" : "watcher-start";
      const res = await fetch("/api/sync/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      if (res.ok) {
        setIsWatcherRunning(data.isWatcherRunning);
        pollLogsOnly();
      } else {
        alert("Watcher action failed: " + data.error);
      }
    } catch (e: any) {
      alert("Watcher toggle failed: " + e.message);
    }
  };

  // Triggers main Google Cloud Sync action
  const triggerSheetSync = async () => {
    if (isSyncing) return;
    
    setIsSyncing(true);
    setSyncLogs([]);
    setActiveTab("sync"); // Switch to Sync Console Tab to let the user see logs
    
    try {
      const res = await fetch("/api/sync/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" })
      });
      const data = await res.json();
      if (res.ok) {
        // Start polling logs rapidly
        setPollingLogs(true);
      } else {
        alert("Synchronization run failed to initiate: " + data.error);
        setIsSyncing(false);
      }
    } catch (e: any) {
      alert("Failed to run synchronization: " + e.message);
      setIsSyncing(false);
    }
  };

  // File Upload utility
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: "hero" | "gallery" | "variant", variantIndex?: number) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingFile(true);
    
    try {
      const file = files[0];
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", prodCategory);
      formData.append("product", prodSlug || "temp-product");
      formData.append("type", type);
      
      if (type === "variant" && variantIndex !== undefined) {
        const v = variants[variantIndex];
        formData.append("variantSlug", v.slug || "var-slug");
      }

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (res.ok) {
        const relPath = data.relativePath;
        if (type === "hero") {
          setProdHeroImage(relPath);
        } else if (type === "gallery") {
          setProdGalleryImages(prev => [...prev, relPath]);
        } else if (type === "variant" && variantIndex !== undefined) {
          setVariants(prev => {
            const updated = [...prev];
            updated[variantIndex].heroImage = relPath;
            return updated;
          });
        }
      } else {
        alert("Upload failed: " + data.error);
      }
    } catch (err: any) {
      alert("File upload error: " + err.message);
    } finally {
      setUploadingFile(false);
    }
  };

  // Specs helper
  const addSpec = () => {
    if (!newSpecKey || !newSpecValue) return;
    setSpecs(prev => [...prev, { key: newSpecKey.trim(), value: newSpecValue.trim() }]);
    setNewSpecKey("");
    setNewSpecValue("");
  };

  const removeSpec = (index: number) => {
    setSpecs(prev => prev.filter((_, i) => i !== index));
  };

  // Story blocks helper
  const addStoryBlock = () => {
    if (!newBlockContent) return;
    setStoryBlocks(prev => [...prev, { type: newBlockType, content: newBlockContent.trim() }]);
    setNewBlockContent("");
  };

  const removeStoryBlock = (index: number) => {
    setStoryBlocks(prev => prev.filter((_, i) => i !== index));
  };

  // Variants helper
  const addVariant = () => {
    if (!newVariantName) return;
    const vSlug = newVariantName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    
    // Ensure only one variant is designated default initially if checked
    const list = [...variants];
    if (newVariantIsDefault) {
      list.forEach((varItem) => {
        varItem.isDefault = false;
      });
    }

    list.push({
      slug: vSlug,
      name: newVariantName.trim(),
      type: newVariantType,
      value: newVariantValue.trim() || "#D4AF37",
      price: newVariantPrice.trim(),
      isDefault: newVariantIsDefault || list.length === 0, // Force default if it's the first
      heroImage: newVariantHero,
      galleryImages: []
    });

    setVariants(list);
    setNewVariantName("");
    setNewVariantValue("");
    setNewVariantPrice("PKR ");
    setNewVariantIsDefault(false);
    setNewVariantHero("");
  };

  const removeVariant = (index: number) => {
    setVariants(prev => {
      const list = prev.filter((_, i) => i !== index);
      // Ensure at least one default variant remains if list is not empty
      if (list.length > 0 && !list.some(v => v.isDefault)) {
        list[0].isDefault = true;
      }
      return list;
    });
  };

  const setVariantAsDefault = (index: number) => {
    setVariants(prev => {
      return prev.map((v, i) => ({
        ...v,
        isDefault: i === index
      }));
    });
  };

  // Product submission
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodTitle || !prodCategory) {
      alert("Product Title and Category Slug are required!");
      return;
    }

    const calculatedSlug = prodSlug || prodTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-");

    const productPayload = {
      id: editingProduct?.id || calculatedSlug,
      slug: calculatedSlug,
      category_slug: prodCategory,
      subcategory: prodSubcategory,
      subcategory_slug: prodSubcategory,
      title: prodTitle,
      price: prodPrice,
      short_description: prodDescription,
      hero_image: prodHeroImage,
      gallery_images: prodGalleryImages,
      story_content: storyBlocks,
      specifications: specs,
      has_variants: hasVariants && variants.length > 0,
      variants: hasVariants ? variants : []
    };

    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(productPayload)
      });
      const data = await res.json();
      if (res.ok) {
        alert(`Product '${prodTitle}' saved successfully! Individual product.csv generated.`);
        fetchCatalog();
        resetEditorForm();
        setActiveTab("dashboard");
      } else {
        alert("Failed to save product: " + data.error);
      }
    } catch (err: any) {
      alert("Error saving product: " + err.message);
    }
  };

  const resetEditorForm = () => {
    setEditingProduct(null);
    setProdTitle("");
    setProdSlug("");
    setProdCategory("lighting");
    setProdSubcategory("");
    setProdPrice("PKR ");
    setProdDescription("");
    setProdHeroImage("");
    setProdGalleryImages([]);
    setSpecs([]);
    setStoryBlocks([]);
    setHasVariants(false);
    setVariants([]);
  };

  const handleEditProduct = (prod: any) => {
    setEditingProduct(prod);
    setProdTitle(prod.title || "");
    setProdSlug(prod.slug || "");
    setProdCategory(prod.category_slug || "lighting");
    setProdSubcategory(prod.subcategory || prod.subcategory_slug || "");
    setProdPrice(prod.price || "PKR ");
    setProdDescription(prod.short_description || "");
    setProdHeroImage(prod.hero_image || "");
    setProdGalleryImages(prod.gallery_images || []);
    setSpecs(prod.specifications || []);
    setStoryBlocks(prod.story_content || []);
    setHasVariants(prod.has_variants || false);
    setVariants(prod.variants || []);
    
    setActiveTab("editor");
  };

  const handleDeleteProduct = async (category: string, slug: string, title: string) => {
    if (!confirm(`Are you absolutely sure you want to delete '${title}'? This will wipe out its local folder, metadata, and product.csv.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/products?category=${category}&product=${slug}`, {
        method: "DELETE"
      });
      const data = await res.json();
      if (res.ok) {
        alert("Product deleted successfully.");
        fetchCatalog();
      } else {
        alert("Failed to delete: " + data.error);
      }
    } catch (e: any) {
      alert("Error deleting product: " + e.message);
    }
  };

  // Filtering products for dashboard
  const filteredProducts = products.filter(p => {
    if (selectedCategoryFilter === "all") return true;
    return p.category_slug.toLowerCase() === selectedCategoryFilter.toLowerCase();
  });

  return (
    <div className="flex-1 flex overflow-hidden min-h-screen text-txt-primary">
      
      {/* 1. LEFT SIDEBAR NAVIGATION PANEL */}
      <aside className="w-64 border-r border-white/[0.04] bg-background/90 backdrop-blur-xl flex flex-col p-6 z-10">
        
        {/* Sleek Gold Accent Header Logo */}
        <div className="flex items-center gap-3 mb-10 mt-2">
          <div className="size-9 rounded-lg border border-brass bg-brass-glow flex items-center justify-center glow-pulse">
            <Database className="size-5 text-brass" />
          </div>
          <div>
            <h1 className="text-md font-bold tracking-wider text-white">GARMALA</h1>
            <p className="text-[10px] tracking-widest text-brass font-semibold">SYNC STUDIO</p>
          </div>
        </div>

        {/* Sidebar Navigation Items */}
        <nav className="flex flex-col gap-1.5 flex-1">
          <button
            onClick={() => { setActiveTab("dashboard"); resetEditorForm(); }}
            className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer ${
              activeTab === "dashboard"
                ? "bg-brass/10 text-brass border-l-2 border-brass pl-3.5"
                : "text-txt-secondary hover:bg-white/[0.03] hover:text-white"
            }`}
          >
            <LayoutDashboard className="size-4" />
            Catalog Overview
          </button>
          
          <button
            onClick={() => { resetEditorForm(); setActiveTab("editor"); }}
            className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer ${
              activeTab === "editor" && !editingProduct
                ? "bg-brass/10 text-brass border-l-2 border-brass pl-3.5"
                : "text-txt-secondary hover:bg-white/[0.03] hover:text-white"
            }`}
          >
            <Plus className="size-4" />
            Add Product
          </button>
          
          {editingProduct && (
            <button
              onClick={() => setActiveTab("editor")}
              className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer bg-brass/5 text-brass border-l-2 border-brass/50 pl-3.5`}
            >
              <Edit3 className="size-4" />
              Edit: {editingProduct.title.length > 15 ? editingProduct.title.substring(0, 15) + "..." : editingProduct.title}
            </button>
          )}

          <button
            onClick={() => setActiveTab("sync")}
            className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer ${
              activeTab === "sync"
                ? "bg-brass/10 text-brass border-l-2 border-brass pl-3.5"
                : "text-txt-secondary hover:bg-white/[0.03] hover:text-white"
            }`}
          >
            <RefreshCw className="size-4" />
            Synchronizer Console
            {isSyncing && (
              <span className="size-2 rounded-full bg-brass animate-ping ml-auto" />
            )}
          </button>

          <button
            onClick={() => setActiveTab("settings")}
            className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer ${
              activeTab === "settings"
                ? "bg-brass/10 text-brass border-l-2 border-brass pl-3.5"
                : "text-txt-secondary hover:bg-white/[0.03] hover:text-white"
            }`}
          >
            <Settings className="size-4" />
            Settings Manager
          </button>
        </nav>

        {/* Global Connection Health Status Card */}
        <div className="mt-auto border border-white/[0.04] rounded-xl p-4 bg-white/[0.02]">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="size-4 text-brass" />
            <h4 className="text-xs font-semibold text-white tracking-wide">Sync Engine State</h4>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-txt-secondary mt-3">
            {connectionStatus.success ? (
              <CheckCircle2 className="size-4.5 text-success shrink-0" />
            ) : (
              <XCircle className="size-4.5 text-error shrink-0" />
            )}
            <span className="truncate">
              {connectionStatus.success ? "Spreadsheet Connected" : "Credentials Unconfigured"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-txt-secondary mt-2">
            <span className={`size-2.5 rounded-full ${isWatcherRunning ? "bg-success animate-pulse" : "bg-white/10"}`} />
            <span>Image Watcher {isWatcherRunning ? "Active" : "Offline"}</span>
          </div>
        </div>
      </aside>

      {/* 2. MAIN HUB INTERFACE AREA */}
      <main className="flex-1 flex flex-col overflow-y-auto relative z-10 p-10 bg-background/50">
        
        {/* TAB 1: CATALOG OVERVIEW / DASHBOARD */}
        {activeTab === "dashboard" && (
          <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
            
            {/* Elegant Header Title */}
            <div>
              <h2 className="text-3xl font-extrabold text-gold-gradient tracking-tight">Catalog Hub</h2>
              <p className="text-sm text-txt-secondary mt-1.5">Configure, edit, and organize product assets and variant CSV structures locally.</p>
            </div>

            {/* Quick Metrics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              
              <Card>
                <CardContent className="flex items-center gap-4 py-6">
                  <div className="size-12 rounded-lg bg-brass/10 flex items-center justify-center border border-brass/20">
                    <Folder className="size-6 text-brass" />
                  </div>
                  <div>
                    <p className="text-2xs uppercase tracking-widest text-txt-muted font-bold">Categories</p>
                    <h3 className="text-2xl font-bold text-white mt-0.5">{categories.length}</h3>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center gap-4 py-6">
                  <div className="size-12 rounded-lg bg-brass/10 flex items-center justify-center border border-brass/20">
                    <Layers className="size-6 text-brass" />
                  </div>
                  <div>
                    <p className="text-2xs uppercase tracking-widest text-txt-muted font-bold">Products</p>
                    <h3 className="text-2xl font-bold text-white mt-0.5">{products.length}</h3>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center gap-4 py-6">
                  <div className="size-12 rounded-lg bg-brass/10 flex items-center justify-center border border-brass/20">
                    <Database className="size-6 text-brass" />
                  </div>
                  <div>
                    <p className="text-2xs uppercase tracking-widest text-txt-muted font-bold">Synced Assets</p>
                    <h3 className="text-2xl font-bold text-white mt-0.5">
                      {Object.keys(syncDb.uploads || {}).length}
                    </h3>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-center gap-4 py-6">
                  <div className="size-12 rounded-lg bg-brass/10 flex items-center justify-center border border-brass/20">
                    <FileSpreadsheet className="size-6 text-brass" />
                  </div>
                  <div>
                    <p className="text-2xs uppercase tracking-widest text-txt-muted font-bold">Google Sheet</p>
                    <button
                      onClick={triggerSheetSync}
                      className="text-xs font-semibold text-brass hover:text-brass-hover flex items-center gap-1 mt-1 cursor-pointer transition-colors duration-200"
                    >
                      Sync Now
                      <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                </CardContent>
              </Card>

            </div>

            {/* Catalog Grid Data-Table Section */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Product Directory</CardTitle>
                  <CardDescription>Direct representation of `/catalog` subfolders holding individual product CSV files.</CardDescription>
                </div>
                
                {/* Category Filtering Toggle dropdown */}
                <div className="w-56 shrink-0">
                  <Select
                    value={selectedCategoryFilter}
                    onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                  >
                    <option value="all">All Showrooms</option>
                    {(settings.customCategories || []).map((c) => (
                      <option key={c} value={c}>
                        {c.charAt(0).toUpperCase() + c.slice(1)}
                      </option>
                    ))}
                    {categories
                      .filter(c => !(settings.customCategories || []).includes(c.toLowerCase()))
                      .map((c) => (
                        <option key={c} value={c}>
                          {c.charAt(0).toUpperCase() + c.slice(1)} (Unlisted)
                        </option>
                      ))
                    }
                  </Select>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                
                {loadingCatalog ? (
                  <div className="py-20 flex flex-col items-center justify-center gap-3">
                    <div className="size-10 rounded-full border-2 border-white/5 border-t-brass animate-spin" />
                    <p className="text-sm text-txt-secondary font-medium">Scanning catalog directories...</p>
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <div className="py-20 flex flex-col items-center justify-center gap-4">
                    <div className="size-16 rounded-full bg-white/[0.02] border border-white/[0.05] flex items-center justify-center text-txt-muted">
                      <Folder className="size-8" />
                    </div>
                    <div className="text-center">
                      <h4 className="text-md font-bold text-white">No products found</h4>
                      <p className="text-sm text-txt-secondary mt-1">Create a new folder configuration by adding a product.</p>
                    </div>
                    <Button onClick={() => setActiveTab("editor")} variant="outline" size="sm">
                      <Plus className="size-4 mr-1.5" />
                      Create Product
                    </Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/[0.04] bg-white/[0.01]">
                          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-txt-muted">Product</th>
                          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-txt-muted">Category</th>
                          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-txt-muted">Base Price</th>
                          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-txt-muted">Variants</th>
                          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-txt-muted">Local Assets</th>
                          <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-txt-muted">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.04]">
                        {filteredProducts.map((p) => {
                          const heroPath = p.hero_image;
                          const heroUploaded = syncDb.uploads[heroPath] ? true : false;
                          
                          return (
                            <tr key={p.slug} className="hover:bg-white/[0.01] transition-colors duration-200">
                              
                              {/* Product Info Column */}
                              <td className="px-6 py-4 flex items-center gap-3.5">
                                <div className="size-10 rounded bg-white/[0.03] border border-white/[0.06] overflow-hidden flex items-center justify-center shrink-0">
                                  {heroUploaded ? (
                                    <img
                                      src={syncDb.uploads[heroPath].viewLink}
                                      alt=""
                                      className="size-full object-cover"
                                    />
                                  ) : (
                                    <Database className="size-5 text-txt-muted" />
                                  )}
                                </div>
                                <div className="truncate">
                                  <h4 className="text-sm font-bold text-white truncate">{p.title}</h4>
                                  <p className="text-xs text-txt-secondary truncate mt-0.5">/{p.slug}</p>
                                </div>
                              </td>

                              {/* Category Column */}
                              <td className="px-6 py-4 text-sm text-brass font-medium">
                                {p.category_slug}
                              </td>

                              {/* Price Column */}
                              <td className="px-6 py-4 text-sm text-white">
                                {p.price}
                              </td>

                              {/* Has Variants Column */}
                              <td className="px-6 py-4 text-sm">
                                {p.has_variants ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-brass/10 text-brass border border-brass/20">
                                    {p.variants.length} Variants
                                  </span>
                                ) : (
                                  <span className="text-txt-muted text-xs">Single Row</span>
                                )}
                              </td>

                              {/* Sync State Column */}
                              <td className="px-6 py-4 text-xs text-txt-secondary">
                                <div className="flex items-center gap-1.5">
                                  <span className={`size-2 rounded-full ${heroUploaded ? "bg-success" : "bg-brass animate-pulse"}`} />
                                  <span>{heroUploaded ? "Synced" : "Local CSV"}</span>
                                </div>
                              </td>

                              {/* Actions Column */}
                              <td className="px-6 py-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <Button
                                    onClick={() => handleEditProduct(p)}
                                    variant="ghost"
                                    size="sm"
                                    className="size-8 p-0"
                                  >
                                    <Edit3 className="size-4 text-brass" />
                                  </Button>
                                  <Button
                                    onClick={() => handleDeleteProduct(p.category_slug, p.slug, p.title)}
                                    variant="ghost"
                                    size="sm"
                                    className="size-8 p-0 hover:bg-error/10"
                                  >
                                    <Trash2 className="size-4 text-error" />
                                  </Button>
                                </div>
                              </td>

                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  )}

              </CardContent>
            </Card>

          </div>
        )}

        {/* TAB 2: PRODUCT EDITOR (ADD/EDIT) */}
        {activeTab === "editor" && (
          <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
            
            {/* Header Title */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-3xl font-extrabold text-gold-gradient tracking-tight">
                  {editingProduct ? "Product Customizer" : "New Catalog Addition"}
                </h2>
                <p className="text-sm text-txt-secondary mt-1.5">
                  {editingProduct ? `Modify catalog structure and regenerate CSV for '/catalog/${prodCategory}/${prodSlug}'` : "Sanitize folders and initialize local CSV schema."}
                </p>
              </div>
              <Button
                onClick={() => { resetEditorForm(); setActiveTab("dashboard"); }}
                variant="ghost"
                size="sm"
              >
                Back to Dashboard
              </Button>
            </div>

            {/* Core Form Layout */}
            <form onSubmit={handleSaveProduct} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Left Column: Basic Info & Metadata */}
              <div className="lg:col-span-2 flex flex-col gap-6">
                
                <Card>
                  <CardHeader>
                    <CardTitle>Catalog Fields</CardTitle>
                    <CardDescription>Primary schema fields written into product rows.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-txt-secondary">Product Title</label>
                        <Input
                          placeholder="e.g. Matte Onyx Sconce"
                          value={prodTitle}
                          onChange={(e) => {
                            setProdTitle(e.target.value);
                            if (!editingProduct) {
                              setProdSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
                            }
                          }}
                          required
                        />
                      </div>
                      
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-txt-secondary">Sanitized Slug (Folder Name)</label>
                        <Input
                          placeholder="matte-onyx-sconce"
                          value={prodSlug}
                          onChange={(e) => setProdSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"))}
                          disabled={editingProduct !== null} // Lock slug on edit to prevent breaking folder chains
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-txt-secondary">Category / Showroom Group</label>
                        <Select
                          value={prodCategory}
                          onChange={(e) => {
                            setProdCategory(e.target.value);
                            if (e.target.value !== "lighting") {
                              setProdSubcategory("");
                            }
                          }}
                        >
                          <option value="lighting">Lighting Showroom</option>
                          <option value="plumbing">Plumbing Showroom</option>
                          <option value="wood">Woodworks Showroom</option>
                          {prodCategory && !["lighting", "plumbing", "wood"].includes(prodCategory) && (
                            <option value={prodCategory}>
                              {prodCategory.charAt(0).toUpperCase() + prodCategory.slice(1)} Showroom
                            </option>
                          )}
                        </Select>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-txt-secondary">Subcategory</label>
                        {prodCategory === "lighting" ? (
                          <Select
                            value={prodSubcategory}
                            onChange={(e) => setProdSubcategory(e.target.value)}
                          >
                            <option value="">Select Subcategory (None)</option>
                            <option value="premium-chandeliers">Premium Chandeliers</option>
                            <option value="room-chandeliers">Room Chandeliers</option>
                            <option value="wall-lights">Wall Lights</option>
                            <option value="stair-lights">Stair Lights</option>
                            <option value="accessory-lights">Accessory Lights</option>
                            <option value="modern-lights">Modern Lights</option>
                            <option value="garden-lights">Garden Lights</option>
                            {prodSubcategory && !["premium-chandeliers", "room-chandeliers", "wall-lights", "stair-lights", "accessory-lights", "modern-lights", "garden-lights"].includes(prodSubcategory) && (
                              <option value={prodSubcategory}>
                                {prodSubcategory.split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")} (Custom)
                              </option>
                            )}
                          </Select>
                        ) : (
                          <Input
                            placeholder="e.g. faucets, bathtubs"
                            value={prodSubcategory}
                            onChange={(e) => setProdSubcategory(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"))}
                          />
                        )}
                      </div>
                      
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold text-txt-secondary">Base Price (Catalog / Sheet)</label>
                        <Input
                          placeholder="PKR 125,000"
                          value={prodPrice}
                          onChange={(e) => setProdPrice(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-txt-secondary">Short Description (Catalog & SEO)</label>
                      <Textarea
                        placeholder="A brief premium luxury overview of the product, detailed story block is managed below..."
                        value={prodDescription}
                        onChange={(e) => setProdDescription(e.target.value)}
                        rows={3}
                      />
                    </div>

                  </CardContent>
                </Card>

                {/* dynamic specifications builder */}
                <Card>
                  <CardHeader>
                    <CardTitle>Specifications Matrix</CardTitle>
                    <CardDescription>Dynamically serialized as a single JSON map cell in the CSV.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    
                    <div className="flex gap-3">
                      <Input
                        placeholder="Key (e.g. Material)"
                        value={newSpecKey}
                        onChange={(e) => setNewSpecKey(e.target.value)}
                        className="flex-1"
                      />
                      <Input
                        placeholder="Value (e.g. Solid Brass)"
                        value={newSpecValue}
                        onChange={(e) => setNewSpecValue(e.target.value)}
                        className="flex-1"
                      />
                      <Button onClick={addSpec} type="button" variant="outline">
                        Add Spec
                      </Button>
                    </div>

                    {specs.length > 0 && (
                      <div className="border border-white/[0.04] rounded-lg overflow-hidden bg-white/[0.01] mt-2 divide-y divide-white/[0.04]">
                        {specs.map((s, idx) => (
                          <div key={idx} className="flex items-center justify-between px-4 py-2.5 text-sm">
                            <span className="font-semibold text-white">{s.key}</span>
                            <div className="flex items-center gap-4">
                              <span className="text-txt-secondary">{s.value}</span>
                              <button
                                onClick={() => removeSpec(idx)}
                                type="button"
                                className="text-error hover:text-white cursor-pointer"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                  </CardContent>
                </Card>

                {/* Story blocks builder */}
                <Card>
                  <CardHeader>
                    <CardTitle>Luxury Story blocks</CardTitle>
                    <CardDescription>Rich descriptive text blocks, quotes, and layouts written as serialized JSON.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    
                    <div className="flex flex-col gap-3 p-4 rounded-lg bg-white/[0.02] border border-white/[0.04]">
                      <div className="flex items-center gap-4">
                        <Select
                          value={newBlockType}
                          onChange={(e) => setNewBlockType(e.target.value as any)}
                          className="w-40"
                        >
                          <option value="text">Paragraph Block</option>
                          <option value="quote">Luxury Callout Quote</option>
                          <option value="list">Bulleted List Item</option>
                        </Select>
                        <span className="text-xs text-txt-secondary">Add narrative blocks for the product narrative layout</span>
                      </div>
                      
                      <div className="flex gap-3">
                        <Textarea
                          placeholder="Input paragraph copy or quote text block details here..."
                          value={newBlockContent}
                          onChange={(e) => setNewBlockContent(e.target.value)}
                          rows={2}
                          className="flex-1"
                        />
                        <Button onClick={addStoryBlock} type="button" variant="outline" className="self-end h-10">
                          Add Block
                        </Button>
                      </div>
                    </div>

                    {storyBlocks.length > 0 && (
                      <div className="flex flex-col gap-3 mt-2">
                        {storyBlocks.map((b, idx) => (
                          <div
                            key={idx}
                            className="flex items-start justify-between p-4 rounded bg-white/[0.01] border-l-2 border-brass border border-white/[0.04]"
                          >
                            <div className="flex-1 pr-6">
                              <span className="text-[10px] uppercase font-bold text-brass tracking-wider">
                                {b.type === "text" ? "Paragraph" : b.type === "quote" ? "Luxury Callout" : "List Item"}
                              </span>
                              <p className={`text-sm mt-1 text-white whitespace-pre-wrap ${b.type === "quote" ? "italic font-serif pl-3 border-l border-white/20 text-brass-hover" : ""}`}>
                                {b.content}
                              </p>
                            </div>
                            <button
                              onClick={() => removeStoryBlock(idx)}
                              type="button"
                              className="text-error hover:text-white shrink-0 mt-1 cursor-pointer"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                  </CardContent>
                </Card>

              </div>

              {/* Right Column: Assets & Variants */}
              <div className="flex flex-col gap-6">
                
                {/* Media assets Card */}
                <Card>
                  <CardHeader>
                    <CardTitle>Catalog Assets</CardTitle>
                    <CardDescription>Primary images stored inside product folder.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    
                    {/* Hero Image Section */}
                    <div className="flex flex-col gap-2">
                      <label className="text-xs font-semibold text-txt-secondary">Main Hero Cover (First Column)</label>
                      <div className="border border-dashed border-white/10 rounded-lg p-4 bg-white/[0.01] flex flex-col items-center justify-center text-center relative overflow-hidden min-h-[140px]">
                        {prodHeroImage ? (
                          <div className="size-full flex flex-col items-center">
                            <img
                              src={syncDb.uploads[prodHeroImage] ? syncDb.uploads[prodHeroImage].viewLink : `file:///${settings.catalogRoot}/${prodHeroImage}`}
                              alt=""
                              className="h-24 w-auto rounded object-cover border border-white/10 mb-2"
                              onError={(e) => {
                                // Fallback if local absolute path cannot be parsed directly in browser
                                e.currentTarget.style.display = "none";
                              }}
                            />
                            <p className="text-[10px] text-brass truncate w-full max-w-[200px] text-center font-mono">
                              {prodHeroImage}
                            </p>
                            <button
                              onClick={() => setProdHeroImage("")}
                              type="button"
                              className="text-xs text-error mt-1.5 font-medium hover:underline cursor-pointer"
                            >
                              Remove Image
                            </button>
                          </div>
                        ) : (
                          <>
                            <Upload className="size-8 text-brass-muted mb-2" />
                            <span className="text-xs text-txt-secondary font-medium">Select Product Hero File</span>
                            <span className="text-[10px] text-txt-muted mt-1">Saves locally as images/hero.jpg</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleFileUpload(e, "hero")}
                              className="absolute inset-0 opacity-0 cursor-pointer"
                              disabled={uploadingFile}
                            />
                          </>
                        )}
                      </div>
                    </div>

                    {/* Gallery Images Section */}
                    <div className="flex flex-col gap-2">
                      <label className="text-xs font-semibold text-txt-secondary">Gallery Asset List</label>
                      <div className="grid grid-cols-3 gap-2 mb-2">
                        {prodGalleryImages.map((g, idx) => (
                          <div key={idx} className="relative aspect-square border border-white/10 rounded overflow-hidden group">
                            <img
                              src={syncDb.uploads[g] ? syncDb.uploads[g].viewLink : `file:///${settings.catalogRoot}/${g}`}
                              alt=""
                              className="size-full object-cover"
                            />
                            <button
                              onClick={() => setProdGalleryImages(prev => prev.filter((_, i) => i !== idx))}
                              type="button"
                              className="absolute inset-0 bg-background/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 text-error cursor-pointer"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <div className="border border-dashed border-white/10 rounded-lg p-4 bg-white/[0.01] flex flex-col items-center justify-center text-center relative overflow-hidden min-h-[100px]">
                        <Upload className="size-6 text-brass-muted mb-1" />
                        <span className="text-xs text-txt-secondary">Add Gallery File</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleFileUpload(e, "gallery")}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                          disabled={uploadingFile}
                        />
                      </div>
                    </div>

                  </CardContent>
                </Card>

                {/* Variant Manager Card */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <div>
                      <CardTitle>Variant Matrix</CardTitle>
                      <CardDescription>Create multiple variant SKU rows.</CardDescription>
                    </div>
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        id="has-variants-check"
                        checked={hasVariants}
                        onChange={(e) => setHasVariants(e.target.checked)}
                        className="size-4 text-brass rounded accent-brass border-white/15 bg-background focus:ring-brass"
                      />
                      <label htmlFor="has-variants-check" className="ml-2 text-xs font-semibold text-white select-none cursor-pointer">
                        Enable SKUs
                      </label>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    
                    {hasVariants && (
                      <div className="flex flex-col gap-3 p-4 rounded-lg bg-white/[0.02] border border-white/[0.04]">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] uppercase font-bold text-txt-secondary">Variant Name</label>
                            <Input
                              placeholder="e.g. Brushed Gold"
                              value={newVariantName}
                              onChange={(e) => setNewVariantName(e.target.value)}
                            />
                          </div>
                          
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] uppercase font-bold text-txt-secondary">Option Type</label>
                            <Select
                              value={newVariantType}
                              onChange={(e) => setNewVariantType(e.target.value as any)}
                            >
                              <option value="Color">Color</option>
                              <option value="Size">Size</option>
                              <option value="Material">Material</option>
                            </Select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] uppercase font-bold text-txt-secondary">Option Value (Hex / Text)</label>
                            <div className="flex gap-1.5">
                              {newVariantType === "Color" && (
                                <input
                                  type="color"
                                  value={newVariantValue.startsWith("#") && newVariantValue.length === 7 ? newVariantValue : "#d4af37"}
                                  onChange={(e) => setNewVariantValue(e.target.value)}
                                  className="size-10 rounded border border-white/10 bg-input-bg cursor-pointer shrink-0"
                                />
                              )}
                              <Input
                                placeholder={newVariantType === "Color" ? "#d4af37" : "12-Inch"}
                                value={newVariantValue}
                                onChange={(e) => setNewVariantValue(e.target.value)}
                                className="flex-1"
                              />
                            </div>
                          </div>
                          
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] uppercase font-bold text-txt-secondary">Variant Price</label>
                            <Input
                              placeholder="PKR 135,000"
                              value={newVariantPrice}
                              onChange={(e) => setNewVariantPrice(e.target.value)}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/[0.04]">
                          <div className="flex items-center">
                            <input
                              type="checkbox"
                              id="is-default-var"
                              checked={newVariantIsDefault}
                              onChange={(e) => setNewVariantIsDefault(e.target.checked)}
                              className="size-4 text-brass rounded accent-brass border-white/15 bg-background"
                            />
                            <label htmlFor="is-default-var" className="ml-2 text-xs text-txt-secondary cursor-pointer select-none">
                              Storefront Default
                            </label>
                          </div>

                          <Button onClick={addVariant} type="button" variant="outline" size="sm">
                            Add Variant SKU
                          </Button>
                        </div>

                      </div>
                    )}

                    {hasVariants && variants.length > 0 && (
                      <div className="flex flex-col gap-2 mt-2">
                        <label className="text-xs font-semibold text-txt-secondary">Configured SKU Rows</label>
                        <div className="flex flex-col gap-2.5">
                          {variants.map((v, idx) => (
                            <div
                              key={idx}
                              className={`flex flex-col gap-2.5 p-3 rounded border bg-white/[0.01] ${v.isDefault ? "border-brass/35" : "border-white/[0.04]"}`}
                            >
                              <div className="flex items-center justify-between">
                                <div>
                                  <span className={`text-[10px] uppercase px-1.5 py-0.5 rounded font-bold mr-2 ${v.isDefault ? "bg-brass/25 text-brass-hover" : "bg-white/[0.05] text-txt-secondary"}`}>
                                    {v.isDefault ? "DEFAULT" : "SKU"}
                                  </span>
                                  <span className="text-sm font-bold text-white">{v.name}</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {!v.isDefault && (
                                    <button
                                      onClick={() => setVariantAsDefault(idx)}
                                      type="button"
                                      className="text-2xs text-brass hover:underline cursor-pointer mr-2"
                                    >
                                      Make Default
                                    </button>
                                  )}
                                  <button
                                    onClick={() => removeVariant(idx)}
                                    type="button"
                                    className="text-error hover:text-white cursor-pointer"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 text-xs text-txt-secondary">
                                <div>
                                  <p className="text-[9px] uppercase tracking-wider text-txt-muted">Option</p>
                                  <p className="mt-0.5 text-white font-mono">{v.type}: {v.value}</p>
                                </div>
                                <div>
                                  <p className="text-[9px] uppercase tracking-wider text-txt-muted">Price</p>
                                  <p className="mt-0.5 text-white">{v.price || prodPrice}</p>
                                </div>
                                
                                {/* Mini variant image drop */}
                                <div>
                                  <p className="text-[9px] uppercase tracking-wider text-txt-muted">SKU Image</p>
                                  <div className="mt-1 flex items-center gap-1">
                                    <div className="size-6 rounded border border-white/10 bg-input-bg overflow-hidden flex items-center justify-center shrink-0">
                                      {v.heroImage ? (
                                        <img
                                          src={syncDb.uploads[v.heroImage] ? syncDb.uploads[v.heroImage].viewLink : `file:///${settings.catalogRoot}/${v.heroImage}`}
                                          alt=""
                                          className="size-full object-cover"
                                        />
                                      ) : (
                                        <Upload className="size-3 text-txt-muted" />
                                      )}
                                    </div>
                                    <span className="text-[9px] hover:text-brass cursor-pointer relative font-medium">
                                      {v.heroImage ? "Change" : "Upload"}
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => handleFileUpload(e, "variant", idx)}
                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                        disabled={uploadingFile}
                                      />
                                    </span>
                                  </div>
                                </div>
                              </div>

                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  </CardContent>
                </Card>

                {/* Submissions buttons */}
                <div className="flex gap-3">
                  <Button type="submit" className="flex-1">
                    {editingProduct ? "Save Catalog Item" : "Initialize Catalog CSV"}
                  </Button>
                  
                  <Button
                    onClick={resetEditorForm}
                    type="button"
                    variant="glass"
                    className="shrink-0"
                  >
                    Cancel
                  </Button>
                </div>

              </div>

            </form>

          </div>
        )}

        {/* TAB 3: SYNCHRONIZER CONTROL CENTER */}
        {activeTab === "sync" && (
          <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
            
            {/* Header Title */}
            <div>
              <h2 className="text-3xl font-extrabold text-gold-gradient tracking-tight">Synchronizer Console</h2>
              <p className="text-sm text-txt-secondary mt-1.5">Manage public Google Drive uploads and perform GID-routed Sheet compiled updates.</p>
            </div>

            {/* Sync control cards */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Left Console Card */}
              <div className="flex flex-col gap-6 lg:col-span-1">
                
                <Card>
                  <CardHeader>
                    <CardTitle>Sync Parameters</CardTitle>
                    <CardDescription>Verify active endpoint bindings.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    
                    <div>
                      <h4 className="text-xs font-semibold text-txt-muted uppercase tracking-wider">Master Spreadsheet GID</h4>
                      <p className="text-sm font-bold text-white mt-1 break-all select-all font-mono">
                        {settings.spreadsheetId}
                      </p>
                      {connectionStatus.success && (
                        <p className="text-2xs text-brass mt-1">
                          Connected Sheet Title: "{connectionStatus.title}"
                        </p>
                      )}
                    </div>

                    <hr className="border-white/[0.04]" />

                    <div>
                      <h4 className="text-xs font-semibold text-txt-muted uppercase tracking-wider">Drive Assets Folder</h4>
                      <p className="text-sm text-txt-secondary mt-1 break-all font-mono">
                        {settings.driveFolderId || "Auto-Created 'Garmala Store Assets'"}
                      </p>
                    </div>

                    <hr className="border-white/[0.04]" />

                    {/* Chokidar watcher controller */}
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-semibold text-white tracking-wider">Auto-Drive Watcher</h4>
                        <p className="text-2xs text-txt-secondary mt-0.5">Auto-upload images dropped in folders</p>
                      </div>
                      
                      <Button
                        onClick={toggleWatcher}
                        variant={isWatcherRunning ? "danger" : "outline"}
                        size="sm"
                        className="h-9"
                      >
                        {isWatcherRunning ? (
                          <>
                            <Square className="size-3.5 mr-1.5" />
                            Stop Watcher
                          </>
                        ) : (
                          <>
                            <Play className="size-3.5 mr-1.5" />
                            Start Watcher
                          </>
                        )}
                      </Button>
                    </div>

                  </CardContent>
                </Card>

                {/* Massive Sync Trigger Card */}
                <Card glow>
                  <CardHeader className="text-center pb-2">
                    <CardTitle className="text-gold-gradient text-xl">Cloud Overwrite Sync</CardTitle>
                    <CardDescription>Regenerate Sheets with local compiled CSVs.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col items-center gap-6 py-6">
                    <div className={`size-20 rounded-full border border-brass bg-brass-glow flex items-center justify-center ${isSyncing ? "animate-spin spin-gold border-t-brass" : ""}`}>
                      <RefreshCw className={`size-10 text-brass ${isSyncing ? "" : "hover:rotate-180 transition-transform duration-500"}`} />
                    </div>

                    <div className="text-center w-full">
                      <p className="text-xs text-txt-secondary">
                        {isSyncing
                          ? "Executing synchronization pipeline in the background. Hashing local files, uploading changes, and building Google Sheets cells..."
                          : "Clicking sync initiates a full scan. We compile all folder-level product.csv rows, resolve category tabs, and execute a full clean overwrite."}
                      </p>
                      
                      {isSyncing && (
                        <div className="w-full bg-white/[0.04] rounded-full h-1.5 mt-4 overflow-hidden border border-white/[0.06]">
                          <div className="bg-brass h-full w-2/3 animate-pulse" />
                        </div>
                      )}
                    </div>

                    <Button
                      onClick={triggerSheetSync}
                      disabled={isSyncing}
                      className="w-full h-12 text-md"
                    >
                      {isSyncing ? "Synchronizing..." : "Sync to Google Cloud"}
                    </Button>
                  </CardContent>
                </Card>

              </div>

              {/* Right Live scrolling Terminal Card */}
              <div className="lg:col-span-2 flex flex-col">
                <Card className="flex-1 flex flex-col min-h-[480px]">
                  <CardHeader className="flex flex-row items-center justify-between pb-4">
                    <div>
                      <CardTitle>Console Stream logs</CardTitle>
                      <CardDescription>Real-time terminal of Google API interactions and watchers.</CardDescription>
                    </div>
                    <Button
                      onClick={() => setSyncLogs([])}
                      variant="ghost"
                      size="sm"
                      className="h-8 text-txt-muted hover:text-white"
                    >
                      Clear Terminal
                    </Button>
                  </CardHeader>
                  <CardContent className="flex-1 flex flex-col bg-black/[0.85] p-0 font-mono text-xs overflow-hidden border-t border-white/[0.04]">
                    <div className="flex-1 p-6 overflow-y-auto max-h-[380px] flex flex-col gap-1.5 select-text text-left">
                      {syncLogs.length === 0 ? (
                        <p className="text-txt-muted italic">Console terminal ready. Start auto-watcher or trigger a Sync run to listen...</p>
                      ) : (
                        syncLogs.map((log, idx) => {
                          let colorClass = "text-txt-secondary";
                          if (log.message.includes("[SUCCESS]")) colorClass = "text-success font-semibold";
                          if (log.message.includes("[ERROR]") || log.message.includes("[CRITICAL]")) colorClass = "text-error font-semibold";
                          if (log.message.includes("[UPLOAD]")) colorClass = "text-brass font-medium";
                          if (log.message.includes("[Watcher]")) colorClass = "text-indigo-400";
                          
                          // Trim ISO date for display
                          const timeStr = log.timestamp ? log.timestamp.split("T")[1].substring(0, 8) : "";

                          return (
                            <div key={idx} className={`flex gap-3 leading-relaxed ${colorClass}`}>
                              <span className="text-txt-muted shrink-0 select-none">[{timeStr}]</span>
                              <span className="whitespace-pre-wrap">{log.message}</span>
                            </div>
                          );
                        })
                      )}
                      <div ref={terminalEndRef} />
                    </div>
                  </CardContent>
                </Card>
              </div>

            </div>

          </div>
        )}

        {/* TAB 4: SETTINGS MANAGER */}
        {activeTab === "settings" && (
          <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
            
            {/* Header Title */}
            <div>
              <h2 className="text-3xl font-extrabold text-gold-gradient tracking-tight">Settings Manager</h2>
              <p className="text-sm text-txt-secondary mt-1.5">Configure target spreadsheets, parent Google Drive folder IDs, and local storage configurations.</p>
            </div>

            {/* Config panel layout */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              <div className="lg:col-span-2 flex flex-col gap-6">
                
                <Card>
                  <CardHeader>
                    <CardTitle>Configuration Settings</CardTitle>
                    <CardDescription>Setup details stored in `/catalog/settings.json` locally.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-5">
                    
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-txt-secondary">Google Sheet ID</label>
                      <Input
                        placeholder="1a977UnW_K7AmV-MDZ-GvDMciCxEwyjtlfeVk2So_wfc"
                        value={settings.spreadsheetId}
                        onChange={(e) => setSettings({ ...settings, spreadsheetId: e.target.value })}
                      />
                      <span className="text-[10px] text-txt-muted">The unique ID of the master cataloging Google Sheet.</span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-txt-secondary">Master Parent Google Drive Folder ID</label>
                      <Input
                        placeholder="e.g. 1QxL2... (Leave blank to auto-create 'Garmala Store Assets' inside your Drive)"
                        value={settings.driveFolderId}
                        onChange={(e) => setSettings({ ...settings, driveFolderId: e.target.value })}
                      />
                      <span className="text-[10px] text-txt-muted">The unique ID of the parent folder in Google Drive where product folders will be generated.</span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-txt-secondary">Service Account JSON Path</label>
                      <Input
                        placeholder="./catalog/service-account.json"
                        value={settings.serviceAccountPath}
                        onChange={(e) => setSettings({ ...settings, serviceAccountPath: e.target.value })}
                      />
                      <span className="text-[10px] text-txt-muted">The local relative or absolute path to your GCP service account JSON key credentials file.</span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-txt-secondary">Local Catalog Root Directory (Read-Only Cache)</label>
                      <Input
                        value={settings.catalogRoot || "Resolving to local workspace root: ./catalog"}
                        disabled
                      />
                      <span className="text-[10px] text-txt-muted">Physical absolute path where product metadata and CSV rows will be stored on your hard drive.</span>
                    </div>

                    <div className="pt-2 border-t border-white/[0.04] mt-2">
                      <Button
                        onClick={saveSettingsHandler}
                        disabled={loadingSettings}
                        loading={loadingSettings}
                      >
                        Save Configuration
                      </Button>
                    </div>

                  </CardContent>
                </Card>

                {/* Category & Showroom Control Panel */}
                <Card className="mt-6">
                  <CardHeader>
                    <CardTitle className="text-brass">Showroom & Category Manager</CardTitle>
                    <CardDescription>Manage active showrooms listed inside your editor drop-downs.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    
                    {/* Add Category Form */}
                    <div className="flex gap-2.5">
                      <Input
                        placeholder="e.g. mirrors, vanities, rugs"
                        value={newCategoryInput}
                        onChange={(e) => setNewCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCategory();
                          }
                        }}
                        className="flex-1"
                      />
                      <Button onClick={handleAddCategory} type="button">
                        Add Category
                      </Button>
                    </div>

                    <div className="flex flex-col gap-2.5 mt-2">
                      <label className="text-xs font-semibold text-txt-secondary">Active Categories ({settings.customCategories?.length || 0})</label>
                      <div className="flex flex-wrap gap-2">
                        {settings.customCategories?.map((c) => (
                          <div
                            key={c}
                            className="flex items-center gap-1.5 px-3 py-1 rounded bg-white/[0.03] border border-white/[0.06] text-xs text-white"
                          >
                            <span className="font-medium">{c}</span>
                            <button
                              onClick={() => handleRemoveCategory(c)}
                              type="button"
                              className="text-txt-muted hover:text-error transition-colors cursor-pointer ml-1"
                              title={`Delete ${c}`}
                            >
                              <X className="size-3.5" />
                            </button>
                          </div>
                        ))}
                        {(!settings.customCategories || settings.customCategories.length === 0) && (
                          <p className="text-xs text-txt-muted italic">No custom categories configured. Please configure at least one category.</p>
                        )}
                      </div>
                    </div>

                  </CardContent>
                </Card>

              </div>

              {/* Right Side GCP Guide card */}
              <div>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-brass">Google Cloud Setup Guide</CardTitle>
                    <CardDescription>Setup steps for API integrations.</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4 text-sm text-txt-secondary leading-relaxed">
                    
                    <div className="flex gap-3">
                      <span className="size-6 rounded-full bg-brass/10 border border-brass/20 text-brass text-xs flex items-center justify-center shrink-0 font-bold">1</span>
                      <div>
                        <h4 className="text-xs font-bold text-white uppercase mt-0.5 tracking-wider">Enable Google APIs</h4>
                        <p className="text-xs text-txt-secondary mt-1">
                          Go to the GCP Console, create a project, and enable the **Google Sheets API** and the **Google Drive API**.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3 mt-2">
                      <span className="size-6 rounded-full bg-brass/10 border border-brass/20 text-brass text-xs flex items-center justify-center shrink-0 font-bold">2</span>
                      <div>
                        <h4 className="text-xs font-bold text-white uppercase mt-0.5 tracking-wider">Create Service Account</h4>
                        <p className="text-xs text-txt-secondary mt-1">
                          Create a **Service Account** inside GCP. Generate and download a **JSON credential key**, rename it to `service-account.json` and save it inside your `/catalog` folder.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3 mt-2">
                      <span className="size-6 rounded-full bg-brass/10 border border-brass/20 text-brass text-xs flex items-center justify-center shrink-0 font-bold">3</span>
                      <div>
                        <h4 className="text-xs font-bold text-white uppercase mt-0.5 tracking-wider">Share your spreadsheet</h4>
                        <p className="text-xs text-txt-secondary mt-1">
                          Copy the service account email (e.g. `your-service-account@your-project.iam.gserviceaccount.com`).
                        </p>
                        <p className="text-xs text-txt-secondary mt-1.5 font-semibold text-brass">
                          Share your catalog sheet AND your parent Drive assets folder with this email as an "Editor"!
                        </p>
                      </div>
                    </div>

                  </CardContent>
                </Card>
              </div>

            </div>

          </div>
        )}

      </main>

    </div>
  );
}
