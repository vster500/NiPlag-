
import { db } from "./firebase.js";

import {
  collection,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

"use strict";

const dealsContainer = document.getElementById("deals-products");

const DEALS_CACHE_KEY = "niplagFeaturedDealsV1";
const CACHE_DURATION = 7 * 24 * 60 * 60 * 1000;

let featuredDeals = [];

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
  const image = String(value || "").trim();

  if (
    /^images\/products\/[a-zA-Z0-9._/-]+\.(jpg|jpeg|png|webp)$/i.test(image) ||
    /^https:\/\/[^\s"'<>]+$/i.test(image)
  ) {
    return image;
  }

  return "";
}


// RENDER FEATURED DEALS
function renderDeals(products) {
  if (!products.length) {
    dealsContainer.innerHTML = `
      <div class="deal-empty">
        <div class="deal-empty-icon">🔥</div>
        <h3>No special offers available yet.</h3>
        <p class="muted">
          New wholesale offers will appear here when they are published.
          Check back soon.
        </p>
        <a href="search.html" class="btn">
          Browse wholesale products
        </a>
      </div>
    `;
    return;
  }

  dealsContainer.innerHTML = products.map(product => {
    const image = safeImage(product.imageUrl);

    const wholesale = Number(product.wholesalePrice || 0);
    const retail = Number(product.suggestedRetailPrice || 0);
    const margin = retail - wholesale;

    const detailsLink = product.slug
  ? `product.html?p=${encodeURIComponent(product.slug)}`
  : `product.html?id=${encodeURIComponent(product.id)}`;
    let marginDisplay = "";

    if (retail > 0 && margin > 0) {
      marginDisplay = `
        <div class="deal-margin-box">
          <span>Potential gross margin</span>
          <strong>${money(margin)}</strong>
        </div>
      `;
    } else if (retail > 0 && margin <= 0) {
      marginDisplay = `
        <div class="deal-margin-warning">
          Resale price needs review
        </div>
      `;
    }

    return `
      <article class="product-card deal-card">

        <a href="${detailsLink}" class="deal-card-link">

          <div class="deal-card-image">
            ${image ? `
              <img
                src="${escapeHTML(image)}"
                alt="${escapeHTML(product.name)}"
                loading="lazy"
              >
            ` : `
              <div class="deal-image-placeholder">
                📦
              </div>
            `}

            <span class="deal-badge">
              SPECIAL FIND
            </span>
          </div>

        </a>

        <div class="deal-card-body">

          <div class="deal-card-topline">
            <span class="deal-category">
              ${escapeHTML(product.category || "Other")}
            </span>

            ${product.verified === true ? `
              <span class="deal-verified">
                ✓ Verified
              </span>
            ` : ""}
          </div>

          <a href="${detailsLink}" class="deal-card-link">
            <h3 class="deal-product-name">
              ${escapeHTML(product.name)}
            </h3>
          </a>

          <div class="deal-wholesale">
            <span>Wholesale price</span>
            <strong>${money(wholesale)}</strong>
          </div>

          <div class="deal-price-details">

            <div class="deal-retail-box">
              <span>Suggested selling</span>
              <strong>${retail > 0 ? money(retail) : "Not set"}</strong>
            </div>

            ${marginDisplay}

          </div>

          <div class="deal-card-meta">
            <span>
              📍 ${escapeHTML(
                String(product.supplierLocation || "Not specified")
                  .replace(/^\s*📍?\s*wholesaler\s*:\s*/i, "")
              )}
            </span>

            <span>
              MOQ: ${escapeHTML(product.moq || 1)}
            </span>
          </div>

          <a href="${detailsLink}" class="deal-view-button">
            View deal →
          </a>

        </div>

      </article>
    `;
  }).join("");
  }

// LOAD CACHED DEALS FIRST
function loadCachedDeals() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(DEALS_CACHE_KEY) || "null"
    );

    if (
      saved &&
      Array.isArray(saved.products) &&
      Date.now() - saved.savedAt < CACHE_DURATION
    ) {
      featuredDeals = saved.products;
      renderDeals(featuredDeals);
      return true;
    }
  } catch (error) {
    console.warn("Deals cache unavailable:", error);
  }

  return false;
}

// SAVE FRESH DEALS
function saveDealsCache(products) {
  try {
    localStorage.setItem(
      DEALS_CACHE_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        products
      })
    );
  } catch (error) {
    console.warn("Could not save deals cache:", error);
  }
}

// FETCH LATEST DEALS FROM FIREBASE
async function loadDeals() {
  if (!dealsContainer) {
    console.error("Deals container not found.");
    return;
  }

  const hasCachedDeals = loadCachedDeals();

  if (!hasCachedDeals) {
    dealsContainer.innerHTML = `
      <div class="notice">Loading special offers...</div>
    `;
  }

  try {
    const publishedQuery = query(
      collection(db, "products"),
      where("status", "==", "published")
    );

    const snapshot = await getDocs(publishedQuery);

    const deals = snapshot.docs
      .map(item => {
        const product = item.data();

        return {
          id: item.id,
          slug: product.slug || "",
          name: product.name || "",
          category: product.category || "Other",
          imageUrl: product.imageUrl || "",
          verified: product.verified === true,
          wholesalePrice: Number(product.wholesalePrice || 0),
          suggestedRetailPrice: Number(product.suggestedRetailPrice || 0),
          supplierLocation: product.supplierLocation || "",
          moq: product.moq || 1
        };
      })
      .filter(product => {
        const original = snapshot.docs.find(
          item => item.id === product.id
        );

        return original?.data().featuredDeal === true;
      });

    featuredDeals = deals;

    saveDealsCache(featuredDeals);

    renderDeals(featuredDeals);

  } catch (error) {
    console.error("Deals loading error:", error);

    // Keep cached deals visible if Firebase is unavailable
    if (!hasCachedDeals) {
      dealsContainer.innerHTML = `
        <div class="notice">
          <h3>Unable to load special offers.</h3>
          <p>Please check your internet connection and try again.</p>
        </div>
      `;
    }
  }
}

loadDeals();
      
