
import { db, auth } from "./firebase.js";

import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
      serverTimestamp,
  writeBatch,
  setDoc
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";

"use strict";

const ADMIN_UID = "hSrcvZLpvBSAY9RguhhsbulFrnF3";
const PRODUCTS_COLLECTION = "products";
const PRICE_HISTORY_COLLECTION = "productPriceHistory";

const form = document.getElementById("product-form");
const imageInput = document.getElementById("product-image-file");
const previewImage = document.getElementById("product-image-preview");
const previewMessage = document.getElementById("image-preview-message");
const imageStatus = document.getElementById("image-status");
const removeImageButton = document.getElementById("remove-image");
const accessSelect = document.getElementById("contact-access");
const feeWrap = document.getElementById("unlock-fee-wrap");
const feeInput = document.getElementById("unlock-fee");
const freeContactFields = document.getElementById("free-contact-fields");
const supplierWhatsAppInput = document.getElementById("supplier-whatsapp");
const supplierTikTokInput = document.getElementById("supplier-tiktok");
const productList = document.getElementById("admin-product-list");
const formMessage = document.getElementById("form-message");
const storageStatus = document.getElementById("storage-status");

let products = [];
let editingId = null;
let currentImage = "";

function setStatus(message) {
  if (storageStatus) storageStatus.textContent = message;
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function money(value) {
  return "KES " + Number(value || 0).toLocaleString("en-KE");
}

function createProductSlug(name, currentId = null) {
  const baseSlug = String(name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "product";

  let slug = baseSlug;
  let counter = 2;

  while (products.some(product =>
    product.slug === slug && product.id !== currentId
  )) {
    slug = `${baseSlug}-${counter}`;
    counter++;
  }

  return slug;
}

function normalizeProduct(id, data) {
  return {
    id,
    slug: data.slug || "",
    name: data.name || "",
    category: data.category || "",
    description: data.description || "",
    image: data.imageUrl || "",
    wholesale: Number(data.wholesalePrice || 0),
    retail: Number(data.suggestedRetailPrice || 0),
    moq: Number(data.moq || 1),
    location: data.supplierLocation || "",
    verified: data.verified === true,
featuredDeal: data.featuredDeal === true,
access: data.contactAccess || "paid",
    fee: Number(data.unlockFee || 0),
    supplierWhatsApp: data.contactAccess === "free"
  ? data.freeSupplierWhatsApp || ""
  : "",
supplierTikTok: data.contactAccess === "free"
  ? data.freeSupplierTikTok || ""
  : "",
    status: data.status || "draft"
  };
}

function firestoreProduct(product) {
  return {
    name: product.name,
    slug: product.slug,
    category: product.category,
    description: product.description,
    imageUrl: product.image,
    wholesalePrice: product.wholesale,
    suggestedRetailPrice: product.retail,
    moq: product.moq,
    supplierLocation: product.location,
    verified: product.verified,
featuredDeal: product.featuredDeal,
contactAccess: product.access,
    unlockFee: product.fee,
    freeSupplierWhatsApp: product.access === "free"
  ? product.supplierWhatsApp
  : "",
freeSupplierTikTok: product.access === "free"
  ? product.supplierTikTok
  : "",
    status: product.status,
    updatedAt: serverTimestamp()
  };
}

async function loadProducts() {
  setStatus("Loading products from Firebase...");

  try {
    const snapshot = await getDocs(
      collection(db, PRODUCTS_COLLECTION)
    );

    products = snapshot.docs.map(item =>
      normalizeProduct(item.id, item.data())
    );

    renderProducts();
    setStatus("Connected to Firebase. Products loaded: " + products.length);
  } catch (error) {
    console.error(error);
    setStatus("Could not load products: " + error.message);
  }
}
function escapeXml(value) {
  return String(value).replace(/[<>&'"]/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;"
  })[char]);
}

function generateProductSitemap() {
  const published = products.filter(product =>
    product.status === "published"
  );

  const urls = [
    "https://niplag.co.ke/",
    "https://niplag.co.ke/categories.html",
    "https://niplag.co.ke/search.html",
    "https://niplag.co.ke/deals.html",
    "https://niplag.co.ke/plag-product.html",
    "https://niplag.co.ke/request-item.html",
    "https://niplag.co.ke/calculator.html",
    ...published.map(product =>
      product.slug
  ? `https://niplag.co.ke/product.html?p=${encodeURIComponent(product.slug)}`
  : `https://niplag.co.ke/product.html?id=${encodeURIComponent(product.id)}`
    )
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url>
    <loc>${escapeXml(url)}</loc>
  </url>`).join("\n")}
</urlset>`;

  const blob = new Blob([xml], {
    type: "application/xml;charset=utf-8"
  });

  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = downloadUrl;
  link.download = "sitemap.xml";

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(downloadUrl);

  const status = document.getElementById("sitemap-status");

  if (status) {
    status.textContent =
      `Generated sitemap with ${published.length} published products. Upload this sitemap.xml to the root of your GitHub repository, replacing the old one.`;
  }
}

async function generateInsights() {
  const statusElement = document.getElementById("insights-generation-status");

  try {
    if (statusElement) {
      statusElement.textContent = "Calculating marketplace activity...";
    }

    const publishedProducts = products.filter(
      product => product.status === "published"
    );

    const productMap = new Map(
      publishedProducts.map(product => [product.id, product])
    );

    const activitySnapshot = await getDocs(
      collection(db, "productActivity")
    );

    const now = Date.now();

    function calculateWindow(days) {
      const cutoff = now - days * 24 * 60 * 60 * 1000;

      const productStats = new Map();
      const categoryStats = new Map();

      let totalViews = 0;
      let totalBucketAdds = 0;
      let totalUnlockTaps = 0;
      let totalPoints = 0;

      publishedProducts.forEach(product => {
        productStats.set(product.id, {
          productId: product.id,
          name: product.name,
          category: product.category || "Other",
          views: 0,
          bucketAdds: 0,
          unlockTaps: 0,
          points: 0
        });
      });

      activitySnapshot.forEach(activityDoc => {
        const activity = activityDoc.data();
        const product = productMap.get(activity.productId);

        if (!product) return;

        const activityTime = activity.createdAt?.toMillis
          ? activity.createdAt.toMillis()
          : Date.parse(activity.activityDate || "");

        if (!activityTime || activityTime < cutoff) return;

        const stats = productStats.get(activity.productId);
        const category = product.category || "Other";

        if (!categoryStats.has(category)) {
          categoryStats.set(category, {
            category,
            views: 0,
            bucketAdds: 0,
            unlockTaps: 0,
            points: 0
          });
        }

        const categoryData = categoryStats.get(category);

        if (activity.eventType === "view") {
          stats.views++;
          categoryData.views++;
          totalViews++;
          stats.points += 1;
          categoryData.points += 1;
          totalPoints += 1;
        }

        if (activity.eventType === "bucket_add") {
          stats.bucketAdds++;
          categoryData.bucketAdds++;
          totalBucketAdds++;
          stats.points += 3;
          categoryData.points += 3;
          totalPoints += 3;
        }

        if (activity.eventType === "contact_click") {
          stats.unlockTaps++;
          categoryData.unlockTaps++;
          totalUnlockTaps++;
          stats.points += 10;
          categoryData.points += 10;
          totalPoints += 10;
        }
      });

      const allProducts = Array.from(productStats.values());
      const allCategories = Array.from(categoryStats.values());

      const byPoints = [...allProducts]
        .filter(item => item.points > 0)
        .sort((a, b) => b.points - a.points)
        .slice(0, 10);

      const byViews = [...allProducts]
        .filter(item => item.views > 0)
        .sort((a, b) => b.views - a.views)
        .slice(0, 10);

      const byUnlocks = [...allProducts]
        .filter(item => item.unlockTaps > 0)
        .sort((a, b) => b.unlockTaps - a.unlockTaps)
        .slice(0, 10);

      const popularCategories = allCategories
        .filter(item => item.points > 0)
        .sort((a, b) => b.points - a.points)
        .slice(0, 10);

      return {
        totalViews,
        totalBucketAdds,
        totalUnlockTaps,
        totalPoints,
        trendingCount: byPoints.length,
        trendingProducts: byPoints,
        mostViewedProducts: byViews,
        mostUnlockedProducts: byUnlocks,
        popularCategories
      };
    }

    const stats7d = calculateWindow(7);
    const stats30d = calculateWindow(30);

    await setDoc(doc(db, "insightsStats", "overview"), {
      generatedAt: serverTimestamp(),
      window7d: stats7d,
      window30d: stats30d
    });

    if (statusElement) {
      statusElement.textContent =
        "Insights generated successfully. The public page can now display the updated statistics.";
    }

  } catch (error) {
    console.error("Insights generation failed:", error);

    if (statusElement) {
      statusElement.textContent =
        "Could not generate insights. Check the console and Firestore permissions.";
    }
  }
}

function updateFeeVisibility() {
  const isFree = accessSelect.value === "free";

  feeWrap.style.display = isFree ? "none" : "block";
  feeInput.disabled = isFree;

  freeContactFields.hidden = !isFree;

  supplierWhatsAppInput.required = isFree;
  supplierWhatsAppInput.disabled = !isFree;
  supplierTikTokInput.disabled = !isFree;
}

function validImagePath(value) {
  return /^images\/products\/[a-zA-Z0-9._/-]+\.(jpg|jpeg|png|webp)$/i.test(value)
    || /^https:\/\/[^\s]+$/i.test(value);
}

function showImagePreview(imagePath) {
  if (!imagePath) {
    previewImage.hidden = true;
    previewImage.removeAttribute("src");
    previewMessage.hidden = false;
    previewMessage.textContent = "No product image selected yet.";
    removeImageButton.hidden = true;
    imageStatus.textContent = "An image is required before publishing.";
    return;
  }

  previewImage.src = imagePath;
  previewImage.hidden = false;
  previewMessage.hidden = true;
  removeImageButton.hidden = false;
  imageStatus.textContent = "Image path entered. Check the preview.";
}

function updateStats() {
  document.getElementById("total-products").textContent = products.length;

  document.getElementById("published-products").textContent =
    products.filter(item => item.status === "published").length;

  document.getElementById("draft-products").textContent =
    products.filter(item => item.status === "draft").length;
}

function renderProducts() {
  const search = document.getElementById("product-search").value
    .trim().toLowerCase();

  const category = document.getElementById("category-filter").value;
  const status = document.getElementById("status-filter").value;

  const filtered = products.filter(product => {
    const matchesSearch =
      product.name.toLowerCase().includes(search) ||
      product.location.toLowerCase().includes(search);

    return matchesSearch &&
      (!category || product.category === category) &&
      (!status || product.status === status);
  });

  if (!filtered.length) {
    productList.innerHTML = `
      <div class="admin-empty">
        <strong>No matching products.</strong>
        <p>Try another search or category filter.</p>
      </div>`;

    updateStats();
    return;
  }

  productList.innerHTML = filtered.map(product => `
    <article class="admin-product-card">
      <img src="${safe(product.image)}"
        alt="${safe(product.name)} product image">

      <div class="admin-product-top">
        <div>
          <h3>${safe(product.name)}</h3>
          <p class="muted">
            ${safe(product.category)} · ${safe(product.location)}
          </p>
        </div>

        <span class="admin-status ${safe(product.status)}">
          ${product.status === "published" ? "Published" : "Draft"}
        </span>
      </div>

      <p>${safe(product.description)}</p>

      <div class="admin-product-details">
        <span>Wholesale: <strong>${money(product.wholesale)}</strong></span>
        <span>Suggested selling:
          <strong>${product.retail ? money(product.retail) : "Not set"}</strong>
        </span>
        <span>MOQ: <strong>${safe(product.moq)}</strong></span>
      </div>

      <div class="admin-product-tags">
        <span class="admin-tag">
          ${product.verified ? "Verified" : "Not verified"}
        </span>
        <span class="admin-tag">
  ${product.featuredDeal ? "🔥 Special Offer" : "Regular Listing"}
</span>

        <span class="admin-tag">
          ${product.access === "free"
            ? "Free contact"
            : "Locked · " + money(product.fee)}
        </span>
      </div>

      <div class="admin-product-actions">
        <button type="button" class="btn btn-outline"
          data-action="edit" data-id="${safe(product.id)}">Edit</button>

        <button type="button" class="btn btn-outline"
          data-action="toggle" data-id="${safe(product.id)}">
          ${product.status === "published" ? "Move to Draft" : "Publish"}
        </button>

        <button type="button" class="btn admin-delete"
          data-action="delete" data-id="${safe(product.id)}">Delete</button>
      </div>
    </article>
  `).join("");

  updateStats();
}

function resetForm() {
  form.reset();
  editingId = null;
  currentImage = "";
  imageInput.value = "";

  document.getElementById("minimum-quantity").value = 1;
  feeInput.value = 50;
  supplierWhatsAppInput.value = "";
supplierTikTokInput.value = "";
  document.getElementById("featured-deal").value = "no";

  document.getElementById("form-heading").textContent = "Add New Product";
  document.getElementById("save-product").textContent = "Save Product";
  document.getElementById("cancel-edit").hidden = true;

  formMessage.textContent = "";
  showImagePreview("");
  updateFeeVisibility();
}

function editProduct(id) {
  const product = products.find(item => item.id === id);
  if (!product) return;

  editingId = id;
  currentImage = product.image || "";

  document.getElementById("product-name").value = product.name;
  document.getElementById("product-category").value = product.category;
  document.getElementById("product-description").value = product.description;
  document.getElementById("wholesale-price").value = product.wholesale;
  document.getElementById("retail-price").value = product.retail || "";
  document.getElementById("minimum-quantity").value = product.moq;
  document.getElementById("supplier-location").value = product.location;

  document.getElementById("verified-status").value =
    product.verified ? "yes" : "no";
  document.getElementById("featured-deal").value =
  product.featuredDeal ? "yes" : "no";

  accessSelect.value = product.access;
  feeInput.value = product.fee;
  supplierWhatsAppInput.value = product.supplierWhatsApp || "";
supplierTikTokInput.value = product.supplierTikTok || "";
  document.getElementById("product-status").value = product.status;

  imageInput.value = currentImage;

  document.getElementById("form-heading").textContent = "Edit Product";
  document.getElementById("save-product").textContent = "Update Product";
  document.getElementById("cancel-edit").hidden = false;

  showImagePreview(currentImage);
  updateFeeVisibility();

  document.getElementById("add-product").scrollIntoView({
    behavior: "smooth"
  });
}

async function deleteProduct(id) {
  const product = products.find(item => item.id === id);
  if (!product) return;

  if (!confirm("Permanently delete " + product.name + " from Firebase?")) {
    return;
  }

  try {
    await deleteDoc(doc(db, PRODUCTS_COLLECTION, id));

    if (editingId === id) resetForm();

    await loadProducts();
    formMessage.textContent = "Product deleted from Firebase.";
  } catch (error) {
    console.error(error);
    alert("Could not delete product: " + error.message);
  }
}

form.addEventListener("submit", async function(event) {
  event.preventDefault();

  const status = document.getElementById("product-status").value;

  const product = {
    name: document.getElementById("product-name").value.trim(),
    category: document.getElementById("product-category").value,
    description: document.getElementById("product-description").value.trim(),
    image: imageInput.value.trim(),
    wholesale: Number(document.getElementById("wholesale-price").value),
    retail: Number(document.getElementById("retail-price").value || 0),
    moq: Number(document.getElementById("minimum-quantity").value),
    location: document.getElementById("supplier-location").value.trim(),
    verified: document.getElementById("verified-status").value === "yes",
featuredDeal: document.getElementById("featured-deal").value === "yes",
access: accessSelect.value,
fee: accessSelect.value === "free" ? 0 : Number(feeInput.value),

supplierWhatsApp: accessSelect.value === "free"
  ? supplierWhatsAppInput.value.replace(/\D/g, "")
  : "",

supplierTikTok: accessSelect.value === "free"
  ? supplierTikTokInput.value.trim().replace(/^@/, "")
  : "",
    status
  };

    // GENERATE OR PRESERVE PRODUCT SLUG
  const existingProduct = editingId
    ? products.find(item => item.id === editingId)
    : null;

  product.slug = existingProduct?.slug ||
    createProductSlug(product.name, editingId);
  
  if (
    !product.name ||
    !product.category ||
    !product.description ||
    !product.location ||
    product.wholesale < 0 ||
    product.retail < 0 ||
    product.moq < 1 ||
    !Number.isFinite(product.wholesale) ||
    !Number.isFinite(product.retail) ||
    !Number.isFinite(product.moq) ||
    (product.access === "paid" &&
      (!Number.isFinite(product.fee) || product.fee < 0))
  ) {
    formMessage.textContent = "Please check all required fields.";
    return;
  }
  if (product.access === "free") {
  if (!/^\d{10,15}$/.test(product.supplierWhatsApp)) {
    formMessage.textContent =
      "Enter a valid supplier WhatsApp number with country code, e.g. 2547XXXXXXXX.";
    return;
  }

  if (
    product.supplierTikTok &&
    !/^[a-zA-Z0-9._]{2,24}$/.test(product.supplierTikTok)
  ) {
    formMessage.textContent =
      "Enter a valid TikTok username without the @ symbol.";
    return;
  }
  }

  if (product.image && !validImagePath(product.image)) {
    formMessage.textContent =
      "Use a valid image path, e.g. images/products/led-bulb.jpg";
    return;
  }

  if (status === "published" && !product.image) {
    formMessage.textContent =
      "An image path is required before publishing.";
    return;
  }

  const saveButton = document.getElementById("save-product");
  saveButton.disabled = true;
  formMessage.textContent = "Saving product to Firebase...";

  try {
    const data = firestoreProduct(product);

 if (editingId) {
  const existingProduct = products.find(
    item => item.id === editingId
  );

  const oldPrice = Number(
    existingProduct?.wholesale ?? product.wholesale
  );

  const batch = writeBatch(db);

  batch.update(
    doc(db, PRODUCTS_COLLECTION, editingId),
    data
  );

  if (oldPrice !== product.wholesale) {
    const historyRef = doc(
      collection(db, PRICE_HISTORY_COLLECTION)
    );

    batch.set(historyRef, {
      productId: editingId,
      productName: product.name,
      oldPrice: oldPrice,
      newPrice: product.wholesale,
      changeType: product.wholesale < oldPrice
        ? "decrease"
        : "increase",
      changedAt: serverTimestamp()
    });
  }

  await batch.commit();

} else {
  data.createdAt = serverTimestamp();

  await addDoc(
    collection(db, PRODUCTS_COLLECTION),
    data
  );
 }

    await loadProducts();

    formMessage.textContent = "Product saved successfully in Firebase.";
    resetForm();
  } catch (error) {
    console.error(error);
    formMessage.textContent = "Save failed: " + error.message;
  } finally {
    saveButton.disabled = false;
  }
});

productList.addEventListener("click", async function(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "edit") {
    editProduct(id);
  }

  if (action === "delete") {
    await deleteProduct(id);
  }

  if (action === "toggle") {
    const product = products.find(item => item.id === id);
    if (!product) return;

    if (product.status === "draft" && !product.image) {
      alert("Add a valid product image before publishing.");
      return;
    }

    try {
      const newStatus =
        product.status === "published" ? "draft" : "published";

      await updateDoc(
        doc(db, PRODUCTS_COLLECTION, id),
        {
          status: newStatus,
          updatedAt: serverTimestamp()
        }
      );

      await loadProducts();
    } catch (error) {
      console.error(error);
      alert("Could not change product status: " + error.message);
    }
  }
});

removeImageButton.addEventListener("click", function() {
  currentImage = "";
  imageInput.value = "";
  showImagePreview("");
});

imageInput.addEventListener("input", function() {
  currentImage = imageInput.value.trim();
  showImagePreview(currentImage);
});

imageInput.addEventListener("change", function() {
  currentImage = imageInput.value.trim();
  showImagePreview(currentImage);
});

previewImage.addEventListener("error", function() {
  imageStatus.textContent = "Image could not be loaded. Check the image path.";
});

previewImage.addEventListener("load", function() {
  imageStatus.textContent = "Image preview loaded successfully.";
});

accessSelect.addEventListener("change", updateFeeVisibility);

document.getElementById("cancel-edit").addEventListener("click", resetForm);

document.getElementById("product-search").addEventListener(
  "input", renderProducts
);

document.getElementById("category-filter").addEventListener(
  "change", renderProducts
);

document.getElementById("status-filter").addEventListener(
  "change", renderProducts
);

function waitForAdmin() {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      unsubscribe();

      if (!user || user.uid !== ADMIN_UID) {
        reject(new Error("Administrator authentication failed."));
        return;
      }

      resolve(user);
    }, reject);
  });
}

async function startAdminProducts() {
  try {
    await waitForAdmin();

    // Replace the old file picker with a GitHub image-path field.
    const imageLabel = document.querySelector(
      'label[for="product-image-file"]'
    );

    imageInput.type = "text";
    imageInput.accept = "";
    imageInput.placeholder = "images/products/led-bulb.jpg";

    if (imageLabel) {
      imageLabel.textContent = "Product image path";
    }

    const imageHelp = imageInput.parentElement;

    if (imageHelp) {
      imageInput.title =
        "Enter a path to an image already uploaded to GitHub.";
    }

    updateFeeVisibility();
    showImagePreview("");
    await loadProducts();
    const sitemapButton = document.getElementById("generate-sitemap");

if (sitemapButton) {
  sitemapButton.addEventListener("click", generateProductSitemap);
  }
    
const insightsButton = document.getElementById("generate-insights");
if (insightsButton) {
  insightsButton.addEventListener("click", generateInsights);
                                 }
    
  } catch (error) {
    console.error(error);
    setStatus(error.message);
  }
}

startAdminProducts();
  
