
import { db } from "./firebase.js";

import {
  collection,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const productsContainer = document.getElementById("home-products");
const latestProductsStatus = document.getElementById("latest-products-status");

const bucketButton = document.getElementById("bucket-button");
const bucketPanel = document.getElementById("bucket-panel");
const bucketClose = document.getElementById("bucket-close");
const bucketCount = document.getElementById("bucket-count");
const bucketItems = document.getElementById("bucket-items");

const BUCKET_KEY = "niplagShoppingBucketV1";
const HOME_PRODUCTS_CACHE_KEY = "niplagHomeProductsV1";

let bucket = loadBucket();
let publishedProducts = [];

function escapeHTML(value) {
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



// LOAD CACHED PRODUCTS FIRST, THEN REFRESH FROM FIREBASE
async function loadHomeProducts() {

  // 1. DISPLAY SAVED PRODUCTS IMMEDIATELY
  try {
    const savedCache = JSON.parse(
      localStorage.getItem(HOME_PRODUCTS_CACHE_KEY) || "null"
    );

    if (
      savedCache &&
      Array.isArray(savedCache.products) &&
      Date.now() - savedCache.savedAt < 7 * 24 * 60 * 60 * 1000
    ) {
      publishedProducts = savedCache.products;
      renderHomeProducts();
    }
  } catch (error) {
    console.warn("Homepage cache unavailable:", error);
  }

  // 2. SHOW SMALL FIREBASE REFRESH MESSAGE
  if (latestProductsStatus) {
    latestProductsStatus.textContent =
      "Checking for latest products...";
    latestProductsStatus.style.display = "block";
  }

  if (!publishedProducts.length) {
    productsContainer.innerHTML =
      '<div class="notice">Loading wholesale products...</div>';
  }

  // 3. FETCH LATEST PRODUCTS FROM FIREBASE
  try {
    const productsQuery = query(
  collection(db, "products"),
  where("status", "==", "published")
);

    const snapshot = await getDocs(productsQuery);

    publishedProducts = snapshot.docs.map(item => {
      const product = item.data();

      return {
        id: item.id,
        name: product.name || "",
        category: product.category || "Other",
        imageUrl: product.imageUrl || "",
        verified: product.verified === true,
        wholesalePrice: Number(product.wholesalePrice || 0),
        supplierLocation: product.supplierLocation || "",
        moq: product.moq || 1
      };
    });

    // 4. SAVE FRESH PRODUCTS TO CACHE
    try {
      localStorage.setItem(
        HOME_PRODUCTS_CACHE_KEY,
        JSON.stringify({
          savedAt: Date.now(),
          products: publishedProducts
        })
      );
    } catch (error) {
      console.warn("Could not save homepage cache:", error);
    }

    // 5. DISPLAY FRESH PRODUCTS
    renderHomeProducts();

    if (latestProductsStatus) {
      latestProductsStatus.textContent = "Latest products updated.";

      setTimeout(() => {
        latestProductsStatus.style.display = "none";
      }, 2000);
    }

  } catch (error) {
    console.error("Product loading error:", error);

    if (latestProductsStatus) {
      latestProductsStatus.textContent = publishedProducts.length
        ? "Showing saved products. Couldn't refresh right now."
        : "Couldn't load the latest products. Please try again later.";
    }

    // Keep cached products visible if Firebase is unavailable
    if (!publishedProducts.length) {
      productsContainer.innerHTML = `
        <div class="notice">
          Products are temporarily unavailable.
          Please try again later.
        </div>`;
    }
  }
      }
                 
  

// DISPLAY PRODUCTS
function renderHomeProducts() {
  if (!publishedProducts.length) {
    productsContainer.innerHTML = `
      <div class="notice">
        No published products yet.
        Check back for new wholesale discoveries.
      </div>`;
    return;
  }

    const displayProducts = [...publishedProducts];

for (let i = displayProducts.length - 1; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1));
  [displayProducts[i], displayProducts[j]] =
    [displayProducts[j], displayProducts[i]];
}

productsContainer.innerHTML = displayProducts.slice(0, 8).map(product => {
    const image = safeImage(product.imageUrl);
    const detailsLink =
      `product.html?id=${encodeURIComponent(product.id)}`;

    return `
      <article class="product-card home-product-card">

        <div class="product-info">

          <a href="${detailsLink}" class="product-open-link">

            ${image ? `
              <img
                class="home-product-image"
                src="${escapeHTML(image)}"
                alt="${escapeHTML(product.name)}"
                loading="lazy">
            ` : `
              <div class="notice">📦 Product image</div>
            `}

            <h3>${escapeHTML(product.name)}</h3>

          </a>

          ${product.verified === true
            ? '<span class="home-verified">✓ VERIFIED</span>'
            : ""}

          <p class="muted">
            ${escapeHTML(product.category || "Other")}
          </p>


<p class="home-product-price">
  ${money(product.wholesalePrice)}
</p>

<div class="home-meta-row">

  <p class="home-location">
    📍 ${escapeHTML(
      String(product.supplierLocation || "To be confirmed")
        .replace(/^\s*📍?\s*wholesaler\s*:\s*/i, "")
    )}
  </p>

  <p class="home-moq">
    📦 MOQ: ${escapeHTML(product.moq || 1)}
  </p>

</div>

<a href="${detailsLink}" class="btn btn-outline">
  View product details
</a>

<button
  type="button"
  class="btn btn-accent add-to-bucket"
  data-id="${escapeHTML(product.id)}">
  + Add to bucket
</button>

</div>
      </article>
    `;
  }).join("");
}

// LOAD SAVED BUCKET
function loadBucket() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(BUCKET_KEY) || "[]"
    );

    return Array.isArray(saved) ? saved : [];
  } catch (error) {
    return [];
  }
}

// SAVE BUCKET
function saveBucket() {
  try {
    localStorage.setItem(BUCKET_KEY, JSON.stringify(bucket));
    return true;
  } catch (error) {
    alert("Could not save your bucket on this device.");
    return false;
  }
}

// UPDATE BUCKET
function renderBucket() {
  const totalItems = bucket.reduce(
    (total, item) => total + Number(item.quantity || 0),
    0
  );

  bucketCount.textContent = totalItems;

  if (!bucket.length) {
    bucketItems.innerHTML = `
      <p class="bucket-empty">Your bucket is empty.</p>`;
    return;
  }

  bucketItems.innerHTML = bucket.map(item => `
    <div class="bucket-item">
      <strong>${escapeHTML(item.name)}</strong>

      <p class="muted">
        ${money(item.price)} × ${item.quantity}
      </p>

      <button
        type="button"
        class="btn btn-outline remove-from-bucket"
        data-id="${escapeHTML(item.id)}">
        Remove
      </button>
    </div>
  `).join("");
}

// ADD PRODUCT TO BUCKET
productsContainer.addEventListener("click", function(event) {
  const button = event.target.closest(".add-to-bucket");
  if (!button) return;

  const product = publishedProducts.find(
    item => item.id === button.dataset.id
  );

  if (!product) return;

  const existing = bucket.find(
    item => item.id === product.id
  );

  if (existing) {
    existing.quantity += 1;
  } else {
    bucket.push({
      id: product.id,
      name: product.name || "Product",
      price: Number(product.wholesalePrice || 0),
      quantity: 1
    });
  }

  if (saveBucket()) {
    renderBucket();

    button.textContent = "✓ Added";
    setTimeout(() => {
      button.textContent = "+ Add to bucket";
    }, 1200);
  }
});

// REMOVE PRODUCT
bucketItems.addEventListener("click", function(event) {
  const button = event.target.closest(".remove-from-bucket");
  if (!button) return;

  bucket = bucket.filter(
    item => item.id !== button.dataset.id
  );

  if (saveBucket()) {
    renderBucket();
  }
});

// OPEN AND CLOSE BUCKET
bucketButton.addEventListener("click", function() {
  window.location.href = "basket.html";
});

bucketClose.addEventListener("click", function() {
  bucketPanel.hidden = true;
});

// INITIALIZE
renderBucket();
loadHomeProducts();
  
