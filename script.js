"use strict";

// ---------- Settings ----------
const PRICE_URL = "https://api.gold-api.com/price/";   // e.g. /price/XAU
const FX_URL = "https://open.er-api.com/v6/latest/USD"; // USD to NPR rate
const REFRESH_SECONDS = 60;
const OZ_G = 31.1035;   // grams in one troy ounce
const TOLA_G = 11.664;  // grams in one tola
const METALS = ["XAU", "XAG"];

// ---------- State ----------
const points = { XAU: [], XAG: [] }; // prices collected while the page is open
const last = { XAU: null, XAG: null };
let countdown = REFRESH_SECONDS;

const $ = id => document.getElementById(id);
const fxInput = $("fx");

// ---------- Formatting ----------
const usd = (n, d = 2) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const npr = n => "NPR " + Math.round(n).toLocaleString("en-IN");

// ---------- Fetching ----------
async function fetchMetal(symbol) {
  const res = await fetch(PRICE_URL + symbol, { cache: "no-store" });
  if (!res.ok) throw new Error("Price request failed (" + res.status + ")");
  const data = await res.json();
  const price = Number(data.price);
  if (!isFinite(price) || price <= 0) throw new Error("Unexpected price data");
  return price;
}

async function fetchRate() {
  try {
    const res = await fetch(FX_URL, { cache: "no-store" });
    const data = await res.json();
    const rate = Number(data.rates && data.rates.NPR);
    if (isFinite(rate) && rate > 0) {
      fxInput.value = rate.toFixed(2);
      $("fx-note").textContent = "Rate updated automatically. You can still edit it.";
      localStorage.setItem("fxRate", rate);
      return;
    }
    throw new Error("No NPR rate");
  } catch (e) {
    const saved = localStorage.getItem("fxRate");
    if (saved) fxInput.value = saved;
    $("fx-note").textContent = "Could not load the live rate. Using the value shown; edit it if needed.";
  }
}

// ---------- Rendering ----------
function renderMetal(symbol) {
  const price = last[symbol];
  if (price === null) return;
  const rate = parseFloat(fxInput.value) || 0;
  const perGram = price / OZ_G;
  $("usd-" + symbol).textContent = usd(price);
  $("gram-" + symbol).textContent = usd(perGram);
  $("tola-" + symbol).textContent = rate ? npr(perGram * TOLA_G * rate) : "--";
  $("ten-" + symbol).textContent = rate ? npr(perGram * 10 * rate) : "--";

  const list = points[symbol];
  const chg = $("chg-" + symbol);
  if (list.length > 1) {
    const diff = price - list[list.length - 2];
    const pct = (diff / list[list.length - 2]) * 100;
    chg.textContent = (diff >= 0 ? "+" : "") + pct.toFixed(2) + "%";
    chg.className = "chg " + (diff >= 0 ? "up" : "down");
  }
  drawSpark(symbol);
}

function renderRatio() {
  if (last.XAU && last.XAG) {
    $("ratio").textContent = (last.XAU / last.XAG).toFixed(1);
  }
}

function drawSpark(symbol) {
  const canvas = $("spark-" + symbol);
  const ratio = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = 90;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const list = points[symbol];
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillStyle = "#9aa3b2";
  if (list.length < 2) {
    ctx.fillText("Collecting data. The chart fills in as prices refresh.", 0, h / 2);
    return;
  }
  const min = Math.min(...list);
  const max = Math.max(...list);
  const span = max - min || 1;
  const x = i => (i * (w - 8)) / (list.length - 1) + 4;
  const y = v => h - 14 - ((v - min) * (h - 28)) / span;

  ctx.strokeStyle = symbol === "XAU" ? "#e0b04a" : "#c6cddb";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  list.forEach((v, i) => (i === 0 ? ctx.moveTo(x(i), y(v)) : ctx.lineTo(x(i), y(v))));
  ctx.stroke();
  ctx.fillText("Since you opened this page", 0, 12);
}

function setStatus(kind, text) {
  $("dot").className = "dot " + kind;
  $("status-text").textContent = text;
}

// ---------- Main update ----------
async function update() {
  setStatus("", "Updating...");
  try {
    const prices = await Promise.all(METALS.map(fetchMetal));
    METALS.forEach((symbol, i) => {
      last[symbol] = prices[i];
      points[symbol].push(prices[i]);
      if (points[symbol].length > 60) points[symbol].shift();
      renderMetal(symbol);
    });
    renderRatio();
    setStatus("live", "Live. Updated " + new Date().toLocaleTimeString("en-GB"));
  } catch (err) {
    setStatus("error", "Could not load prices. Check your internet connection and try again.");
  }
  countdown = REFRESH_SECONDS;
}

// ---------- Events and timers ----------
$("refresh").addEventListener("click", update);

fxInput.addEventListener("input", () => {
  localStorage.setItem("fxRate", fxInput.value);
  METALS.forEach(renderMetal);
});

window.addEventListener("resize", () => METALS.forEach(drawSpark));

setInterval(() => {
  countdown -= 1;
  if (countdown <= 0) update();
}, 1000);

// ---------- Start ----------
fetchRate().then(update);
