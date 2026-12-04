
import { db } from "./firebase.js";

import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-KE");
}

function renderProducts(containerId, items, metric) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.replaceChildren();
  container.classList.add("insights-product-grid");

  if (!items || !items.length) {
    const empty = document.createElement("p");
    empty.className = "insights-empty";
    empty.textContent = "Not enough activity yet.";
    container.appendChild(empty);
    return;
  }

  items.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "insight-card";

    const name = document.createElement("h3");
    name.textContent = `${index + 1}. ${item.name || "Unnamed product"}`;

    const category = document.createElement("p");
    category.textContent = item.category || "";

    const score = document.createElement("strong");

    if (metric.key === "points") {
      score.textContent = `${formatNumber(item.points)} PM`;
    } else {
      score.textContent = `${metric.label}: ${formatNumber(item[metric.key])}`;
    }

    card.append(name, category, score);
    container.appendChild(card);
  });
}

function renderCategories(items) {
  const container = document.getElementById("popular-categories");
  if (!container) return;

  container.replaceChildren();
  container.classList.add("category-chart");

  if (!items || !items.length) {
    const empty = document.createElement("p");
    empty.className = "insights-empty";
    empty.textContent = "Category activity will appear here.";
    container.appendChild(empty);
    return;
  }

  const maxPoints = Math.max(...items.map(item => Number(item.points || 0)), 1);

  const colors = [
    "#23966b",
    "#2878b5",
    "#c8a23c",
    "#8b65b5",
    "#d47745",
    "#398f9b",
    "#bd6680"
  ];

  items.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "category-row";

    const header = document.createElement("div");
    header.className = "category-row-header";

    const name = document.createElement("span");
    name.textContent = item.category || "Other";

    const score = document.createElement("strong");
    score.textContent = `${formatNumber(item.points)} PM`;

    header.append(name, score);

    const bar = document.createElement("div");
    bar.className = "category-bar";

    const fill = document.createElement("div");
    fill.className = "category-bar-fill";
    fill.style.width = `${(Number(item.points || 0) / maxPoints) * 100}%`;
    fill.style.backgroundColor = colors[index % colors.length];

    bar.appendChild(fill);
    row.append(header, bar);
    container.appendChild(row);
  });
}

function renderMarketOverview(stats) {
  const container = document.getElementById("market-overview-chart");
  if (!container) return;

  const values = [
    { label: "Product views", value: Number(stats.totalViews || 0), color: "#2878b5" },
    { label: "Bucket additions", value: Number(stats.totalBucketAdds || 0), color: "#c8a23c" },
    { label: "Unlock taps", value: Number(stats.totalUnlockTaps || 0), color: "#23966b" }
  ];

  const total = values.reduce((sum, item) => sum + item.value, 0);
  container.replaceChildren();

  if (total === 0) {
    const empty = document.createElement("p");
    empty.className = "insights-empty";
    empty.textContent = "No marketplace activity recorded yet.";
    container.appendChild(empty);
    return;
  }

  let currentAngle = 0;
  const segments = values.map(item => {
    const start = currentAngle;
    currentAngle += (item.value / total) * 360;
    return `${item.color} ${start}deg ${currentAngle}deg`;
  });

  const layout = document.createElement("div");
  layout.className = "market-chart-layout";

  const pie = document.createElement("div");
  pie.className = "market-pie";
  pie.style.background = `conic-gradient(${segments.join(", ")})`;

  const legend = document.createElement("div");
  legend.className = "market-chart-legend";

  values.forEach(item => {
    const row = document.createElement("div");
    row.className = "market-legend-item";

    const dot = document.createElement("span");
    dot.className = "market-legend-dot";
    dot.style.backgroundColor = item.color;

    const label = document.createElement("span");
    label.textContent = item.label;

    const count = document.createElement("strong");
    count.textContent = item.value.toLocaleString("en-KE");

    row.append(dot, label, count);
    legend.appendChild(row);
  });

  layout.append(pie, legend);
  container.appendChild(layout);
      }

async function loadInsights() {
  const updated = document.getElementById("insights-updated");

  try {
    const snapshot = await getDoc(
      doc(db, "insightsStats", "overview")
    );

    if (!snapshot.exists()) {
      if (updated) updated.textContent = "Insights have not been generated yet.";
      return;
    }

    const data = snapshot.data();
    const stats = data.window7d || {};
    
    renderMarketOverview(stats);

    document.getElementById("total-views").textContent =
      formatNumber(stats.totalViews);

    document.getElementById("total-bucket-adds").textContent =
      formatNumber(stats.totalBucketAdds);

    document.getElementById("total-unlocks").textContent =
      formatNumber(stats.totalUnlockTaps);

    document.getElementById("trending-count").textContent =
      formatNumber(stats.trendingCount);

    renderProducts(
      "trending-products",
      stats.trendingProducts,
      { key: "points", label: "PM points" }
    );

    renderProducts(
      "most-viewed-products",
      stats.mostViewedProducts,
      { key: "views", label: "Views" }
    );

    renderProducts(
      "most-unlocked-products",
      stats.mostUnlockedProducts,
      { key: "unlockTaps", label: "Unlock taps" }
    );

    renderCategories(stats.popularCategories);

    if (updated) {
      const date = data.generatedAt?.toDate
        ? data.generatedAt.toDate().toLocaleString("en-KE")
        : "Recently";

      updated.textContent = `Last updated: ${date} · Showing the last 7 days`;
    }

  } catch (error) {
    console.error("Could not load NiPlag Insights:", error);

    if (updated) {
      updated.textContent = "Unable to load insights. Please try again later.";
    }
  }
}

loadInsights();
    
