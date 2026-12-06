
import { db } from "./firebase.js";

import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  limit,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";
const params = new URLSearchParams(window.location.search);
const productId = params.get("id");
const productSlug = params.get("p");
const loading = document.getElementById("product-loading");
const errorBox = document.getElementById("product-error");
const content = document.getElementById("product-content");

const NIPLAG_WHATSAPP = "254754058116";
// PRODUCT VIEW TRACKING
const VISITOR_ID_KEY = "niplagVisitorIdV1";

function getVisitorId() {
  let visitorId = localStorage.getItem(VISITOR_ID_KEY);

  if (!visitorId) {
    visitorId = crypto.randomUUID
      ? crypto.randomUUID()
      : "visitor_" + Date.now() + "_" +
        Math.random().toString(36).slice(2);

    localStorage.setItem(VISITOR_ID_KEY, visitorId);
  }

  return visitorId;
}

async function trackProductView(productId) {
  try {
    const visitorId = getVisitorId();

    const activityDate = new Date()
      .toISOString()
      .slice(0, 10);

    const eventId = crypto.randomUUID
  ? crypto.randomUUID()
  : `${Date.now()}_${Math.random().toString(36).slice(2)}`;

const activityId = `contact_${productId}_${eventId}`;

    await setDoc(
      doc(db, "productActivity", activityId),
      {
        productId: productId,
        visitorId: visitorId,
        eventType: "view",
        activityDate: activityDate,
        createdAt: serverTimestamp()
      }
    );

  } catch (error) {
    // Duplicate submissions are rejected by Firestore rules.
    console.warn("Product view tracking unavailable:", error);
  }
}
// BUCKET ADDITION TRACKING
async function trackBucketAdd(productId) {
  try {
    const visitorId = getVisitorId();

    const activityDate = new Date()
      .toISOString()
      .slice(0, 10);

    const activityId =
      `bucket_${productId}_${visitorId}_${activityDate}`;

    await setDoc(
      doc(db, "productActivity", activityId),
      {
        productId: productId,
        visitorId: visitorId,
        eventType: "bucket_add",
        activityDate: activityDate,
        createdAt: serverTimestamp()
      }
    );

  } catch (error) {
    console.warn("Bucket activity tracking unavailable:", error);
  }
}
// SUPPLIER CONTACT CLICK TRACKING
async function trackContactClick(productId) {
  try {
    const visitorId = getVisitorId();

    const activityId =
      `contact_${productId}_${crypto.randomUUID()}`;

    await setDoc(
      doc(db, "productActivity", activityId),
      {
        productId: productId,
        visitorId: visitorId,
        eventType: "contact_click",
        activityDate: new Date().toISOString().slice(0, 10),
        createdAt: serverTimestamp()
      }
    );

  } catch (error) {
    console.warn("Contact click tracking unavailable:", error);
    }
  }
function money(value) {
  return "KES " + Number(value || 0).toLocaleString("en-KE");
}

function safeImage(value) {
  const path = String(value || "");

  if (
    /^https:\/\/[^\s"'<>]+$/i.test(path) ||
    /^images\/products\/[a-zA-Z0-9._/-]+\.(jpg|jpeg|png|webp)$/i.test(path)
  ) {
    return path;
  }

  return "";
}

function showError() {
  loading.hidden = true;
  content.hidden = true;
  errorBox.hidden = false;
}

async function loadProduct() {
  if (!productId && !productSlug) {
    showError();
    return;
  }

  try {
    let productSnapshot = null;

    // PRIORITY 1: Find product using its slug
    if (productSlug) {
      const slugQuery = query(
  collection(db, "products"),
  where("slug", "==", productSlug),
  where("status", "==", "published"),
  limit(1)
);
      const slugResults = await getDocs(slugQuery);

      if (!slugResults.empty) {
        productSnapshot = slugResults.docs[0];
      }
    }

    // PRIORITY 2: Fall back to the existing document ID
    if (!productSnapshot && productId) {
      const productRef = doc(db, "products", productId);
      const idResult = await getDoc(productRef);

      if (idResult.exists()) {
        productSnapshot = idResult;
      }
    }

    if (!productSnapshot || !productSnapshot.exists()) {
      showError();
      return;
    }

    const product = {
      id: productSnapshot.id,
      ...productSnapshot.data()
    };

    if (product.status !== "published") {
      showError();
      return;
    }

    trackProductView(product.id);
    displayProduct(product);

  } catch (error) {
    console.error("Product details error:", error);
    showError();
  }
  }

function displayProduct(product) {
    // PRODUCT SEO METADATA
  const productName = product.name || "Wholesale Product";
  const productDescription = product.description ||
    `Discover ${productName} on NiPlag.`;

  const productPrice = Number(product.wholesalePrice || 0);

  document.title = `${productName} | Wholesale on NiPlag`;

  const metaDescription =
    `${productDescription} Wholesale price: KES ${productPrice.toLocaleString("en-KE")}.`
      .slice(0, 155);

  let descriptionTag = document.querySelector(
    'meta[name="description"]'
  );

  if (!descriptionTag) {
    descriptionTag = document.createElement("meta");
    descriptionTag.name = "description";
    document.head.appendChild(descriptionTag);
  }

  descriptionTag.content = metaDescription;

  const productSlug = product.slug || "";

const canonicalUrl = productSlug
  ? `https://niplag.co.ke/product.html?p=${encodeURIComponent(productSlug)}`
  : `https://niplag.co.ke/product.html?id=${encodeURIComponent(product.id)}`;
  
  let canonicalTag = document.querySelector(
    'link[rel="canonical"]'
  );

  if (!canonicalTag) {
    canonicalTag = document.createElement("link");
    canonicalTag.rel = "canonical";
    document.head.appendChild(canonicalTag);
  }

  canonicalTag.href = canonicalUrl;
  // NORMALIZE PRODUCT URL TO SLUG
if (productSlug && params.get("p") !== productSlug) {
  window.history.replaceState(
    {},
    "",
    `${window.location.pathname}?p=${encodeURIComponent(productSlug)}`
  );
}
  
  const seoImagePath = safeImage(product.imageUrl);

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": productName,
    "description": productDescription,
    "sku": product.id,
    "category": product.category || "Other",
    "image": seoImagePath
      ? [new URL(seoImagePath, window.location.href).href]
      : undefined,
    "offers": productPrice > 0
      ? {
          "@type": "Offer",
          "url": canonicalUrl,
          "priceCurrency": "KES",
          "price": productPrice.toString()
        }
      : undefined
  };

  let schemaScript = document.getElementById("product-schema");

  if (!schemaScript) {
    schemaScript = document.createElement("script");
    schemaScript.id = "product-schema";
    schemaScript.type = "application/ld+json";
    document.head.appendChild(schemaScript);
  }

  schemaScript.textContent = JSON.stringify(productSchema);

  document.getElementById("product-name").textContent =
    product.name || "Unnamed product";

  document.getElementById("product-category").textContent =
    product.category || "Other";

  document.getElementById("product-description").textContent =
    product.description || "No product description available.";

  document.getElementById("product-price").textContent =
    money(product.wholesalePrice);

  document.getElementById("suggested-price").textContent =
    product.suggestedRetailPrice
      ? money(product.suggestedRetailPrice)
      : "Not provided";

  document.getElementById("product-moq").textContent =
    product.moq || 1;

  document.getElementById("product-location").textContent =
    product.supplierLocation || "To be confirmed";

  const verified = document.getElementById("product-verification");

  verified.hidden = product.verified !== true;

  document.getElementById("verification-description").textContent =
    product.verified === true
      ? "This listing has been reviewed by NiPlag."
      : "This listing has not been marked as verified by NiPlag.";

  const imagePath = safeImage(product.imageUrl);
  const image = document.getElementById("product-image");
  const placeholder = document.getElementById("image-placeholder");
  const caption = document.getElementById("image-caption");

  if (imagePath) {
    image.src = imagePath;
    image.alt = product.name || "Product image";
    image.hidden = false;
    placeholder.hidden = true;
    caption.textContent = product.name || "Product image";
  } else {
    image.hidden = true;
    placeholder.hidden = false;
    caption.textContent = "No product image available";
  }

    // PROFIT ESTIMATOR
  const costInput = document.getElementById("estimate-cost");
  const sellingInput = document.getElementById("estimate-selling");
  const quantityInput = document.getElementById("estimate-quantity");
  const expensesInput = document.getElementById("estimate-expenses");

  const profitPerItem = document.getElementById("profit-per-item");
  const netProfitPerItem = document.getElementById("net-profit-per-item");
  const wholesaleTotal = document.getElementById("wholesale-total");
  const profitTotal = document.getElementById("profit-total");

  costInput.value = Number(product.wholesalePrice || 0);

  sellingInput.value =
    Number(product.suggestedRetailPrice || 0);

  function calculateProfit() {
    const cost = Number(costInput.value || 0);
    const selling = Number(sellingInput.value || 0);
    const quantity = Math.max(1, Number(quantityInput.value || 1));
    const expenses = Math.max(0, Number(expensesInput.value || 0));

    if (selling <= 0) {
      profitPerItem.textContent = "Enter selling price";
      netProfitPerItem.textContent = "Enter selling price";
      wholesaleTotal.textContent = money(cost * quantity);
      profitTotal.textContent = "Enter selling price";
      return;
    }

    const grossPerItem = selling - cost;
    const totalWholesale = cost * quantity;
    const netProfit = (grossPerItem * quantity) - expenses;
    const netPerItem = netProfit / quantity;

    profitPerItem.textContent = money(grossPerItem);
    netProfitPerItem.textContent = money(netPerItem);
    wholesaleTotal.textContent = money(totalWholesale);
    profitTotal.textContent = money(netProfit);
  }

  sellingInput.addEventListener("input", calculateProfit);
  quantityInput.addEventListener("input", calculateProfit);
  expensesInput.addEventListener("input", calculateProfit);

  calculateProfit();

  // SUPPLIER CONTACT ACCESS
  const unlockButton = document.getElementById("unlock-button");

  unlockButton.href =
    `unlock.html?id=${encodeURIComponent(product.id)}`;
  unlockButton.addEventListener("click", function() {
  trackContactClick(product.id);
});

  if (product.contactAccess === "free") {
    unlockButton.textContent = "🔓 Get free supplier contact";
  } else if (
    product.contactAccess === "paid" &&
    Number(product.unlockFee) > 0
  ) {
    unlockButton.textContent =
      `🔒 Unlock supplier contact — ${money(product.unlockFee)}`;
  } else {
    unlockButton.textContent = "Contact NiPlag for supplier access";
    unlockButton.href =
      `https://wa.me/${NIPLAG_WHATSAPP}?text=${encodeURIComponent(
        "Hello NiPlag, please help me with supplier access for product " +
        product.name + " (Reference: " + product.id + ")."
      )}`;
  }

  // ORDER THROUGH NIPLAG
  const assistedButton = document.getElementById("assisted-button");

  const message =
    `Hello NiPlag. I want to order through NiPlag.\n\n` +
    `Product: ${product.name || "Product"}\n` +
    `Product ID: ${product.id}\n` +
    `Wholesale price shown: ${money(product.wholesalePrice)}\n` +
    `Minimum order: ${product.moq || 1}\n\n` +
    `Please confirm current stock, final price and delivery arrangements.`;

  assistedButton.href =
    `https://wa.me/${NIPLAG_WHATSAPP}?text=${encodeURIComponent(message)}`;

  assistedButton.target = "_blank";
  assistedButton.rel = "noopener";

  // ADD TO BUCKET
  const addButton = document.getElementById("add-to-basket");

  addButton.addEventListener("click", function() {
    if (
      !window.NiPlagBasket ||
      typeof window.NiPlagBasket.addProduct !== "function"
    ) {
      alert("Bucket is temporarily unavailable. Please refresh the page.");
      return;
    }

    const quantity = Math.max(
      1,
      Number(document.getElementById("estimate-quantity").value || 1)
    );

    const sellingPrice = Number(
      document.getElementById("estimate-selling").value || 0
    );

const saved = window.NiPlagBasket.addProduct(
  product,
  quantity,
  sellingPrice
);

if (!saved) {
  alert("Could not save this product to your Bucket. Please try again.");
  return;
}
    trackBucketAdd(product.id);

    addButton.textContent = "✓ Added to bucket";

    setTimeout(() => {
      addButton.textContent = "🛒 Add to bucket";
    }, 1500);
  });

  loading.hidden = true;
  errorBox.hidden = true;
  content.hidden = false;
}

loadProduct();
