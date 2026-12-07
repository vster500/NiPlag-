
import { db } from "./firebase.js";

import {
  collection,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const productsContainer = document.getElementById("nairobi-products-grid");
const productsCount = document.getElementById("nairobi-products-count");
const searchInput = document.getElementById("nairobi-search");
const categorySelect = document.getElementById("nairobi-category");

const BUCKET_KEY = "niplagShoppingBucketV1";

let publishedProducts = [];
let nairobiProducts = [];

// ESCAPE HTML
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

// FORMAT MONEY
function money(value) {
  return "KES " + Number(value || 0).toLocaleString("en-KE");
}

// VALIDATE PRODUCT IMAGE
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

// RENDER PRODUCTS
function renderProducts(products) {
  if (!products.length) {
    productsContainer.innerHTML = `
      <div class="nai-loading">
        <strong>No matching products found.</strong>
        <p>Try another search or category, or request the product from NiPlag.</p>
        <a href="request-item.html" class="nai-button">
          Request a product
        </a>
      </div>
    `;

    productsCount.textContent = "0 products found";
    return;
  }

  productsCount.textContent =
    `${products.length} product${products.length === 1 ? "" : "s"} found`;

  productsContainer.innerHTML = products.map(product => {
    const image = safeImage(product.imageUrl);
    const detailsLink = product.slug
  ? `product.html?p=${encodeURIComponent(product.slug)}`
  : `product.html?id=${encodeURIComponent(product.id)}`;
    const wholesale = Number(product.wholesalePrice || 0);
    const retail = Number(product.suggestedRetailPrice || 0);
    const profit = retail - wholesale;

    return `
      <article class="product-card search-product-card">
        <div class="product-info">

          <a href="${detailsLink}" class="product-open-link">
            ${image ? `
              <img
                class="home-product-image search-product-image"
                src="${escapeHTML(image)}"
                alt="${escapeHTML(product.name || "Wholesale product")}"
                loading="lazy"
              >
            ` : `
              <div class="search-image-placeholder">
                📦 Product image
              </div>
            `}

            <h3>${escapeHTML(product.name || "Unnamed product")}</h3>
          </a>

          ${product.verified === true
            ? '<span class="home-verified">✓ VERIFIED</span>'
            : ""}

          <p class="search-product-category">
            ${escapeHTML(product.category || "Others")}
          </p>

          <p class="home-product-price">
            ${money(wholesale)}
          </p>

          <div class="search-product-meta-row">
            <p class="search-product-meta">
              📍 ${escapeHTML(product.supplierLocation || "Nairobi")}
            </p>

            <p class="search-product-meta">
              📦 MOQ: ${escapeHTML(product.moq || 1)}
            </p>
          </div>

          ${profit > 0 ? `
            <div class="search-profit-preview">
              <span class="search-retail-label">Suggested retail</span>
              <strong class="search-retail-price">
                ${money(retail)}
              </strong>

              <span class="search-profit-label">Potential profit / unit</span>
              <strong class="search-profit-value">
                ${money(profit)}
              </strong>

              <small>Before transport and other expenses</small>
            </div>
          ` : ""}

          <a
            href="${detailsLink}"
            class="btn btn-outline search-details-btn"
          >
            View product details
          </a>

          <button
            type="button"
            class="btn btn-accent add-to-bucket"
            data-id="${escapeHTML(product.id)}"
          >
            + Add to bucket
          </button>

        </div>
      </article>
    `;
  }).join("");
}

// SEARCH AND CATEGORY FILTER
function filterProducts() {
  const term = searchInput.value.trim().toLowerCase();
  const category = categorySelect.value.trim().toLowerCase();

  let filtered = nairobiProducts;

  if (category) {
    filtered = filtered.filter(product =>
      String(product.category || "").trim().toLowerCase() === category
    );
  }

  if (term) {
    filtered = filtered.filter(product => {
      const searchableText = [
        product.name,
        product.category,
        product.description,
        product.supplierLocation
      ].join(" ").toLowerCase();

      return searchableText.includes(term);
    });
  }

  renderProducts(filtered);
}

// ADD PRODUCT TO BUCKET
productsContainer.addEventListener("click", function(event) {
  const button = event.target.closest(".add-to-bucket");

  if (!button) return;

  const product = nairobiProducts.find(
    item => item.id === button.dataset.id
  );

  if (!product) return;

  let bucket = [];

  try {
    bucket = JSON.parse(localStorage.getItem(BUCKET_KEY) || "[]");

    if (!Array.isArray(bucket)) {
      bucket = [];
    }
  } catch (error) {
    bucket = [];
  }

  const existing = bucket.find(item => item.id === product.id);

  if (existing) {
    existing.quantity = Number(existing.quantity || 0) + 1;
  } else {
    bucket.push({
      id: product.id,
      name: product.name || "Product",
      price: Number(product.wholesalePrice || 0),
      quantity: 1
    });
  }

  try {
    localStorage.setItem(BUCKET_KEY, JSON.stringify(bucket));

    button.textContent = "✓ Added";

    const counter = document.getElementById("basket-count");

    if (counter) {
      counter.textContent = bucket.reduce(
        (total, item) => total + Number(item.quantity || 0),
        0
      );
    }

    setTimeout(() => {
      button.textContent = "+ Add to bucket";
    }, 1200);

  } catch (error) {
    alert("Could not save your bucket on this device.");
  }
});

// LOAD PUBLISHED NAIROBI PRODUCTS
async function loadProducts() {
  try {
    const productsQuery = query(
      collection(db, "products"),
      where("status", "==", "published")
    );

    const snapshot = await getDocs(productsQuery);

    publishedProducts = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    // FILTER USING SUPPLIER LOCATION ONLY
    nairobiProducts = publishedProducts.filter(product =>
      String(product.supplierLocation || "")
        .toLowerCase()
        .includes("nairobi")
    );

    filterProducts();

  } catch (error) {
    console.error("Nairobi products loading error:", error);

    productsContainer.innerHTML = `
      <div class="nai-loading">
        Products could not be loaded.
        Please refresh the page and try again.
      </div>
    `;

    productsCount.textContent = "";
  }
}

// INITIALIZE
searchInput.addEventListener("input", filterProducts);
categorySelect.addEventListener("change", filterProducts);

loadProducts();
