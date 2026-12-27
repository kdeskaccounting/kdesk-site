// Journal entry for disposing of a fixed asset for cash or for nothing.
// Works in whole cents so the entry always balances. Not for trade-ins without commercial
// substance (ASC 845), where a gain is not recognized: the article covers those by hand.
const cents = (v) => Math.round(Number(v) * 100);

export function disposalEntry({ cost, accumulated, proceeds }) {
  const c = cents(cost), a = cents(accumulated), p = cents(proceeds);
  if (![c, a, p].every(Number.isFinite)) return { error: "Enter an amount in all three boxes, like 42,000 or 42000.50." };
  if (c <= 0) return { error: "Original cost must be more than zero." };
  if (a < 0 || p < 0) return { error: "Amounts can't be negative." };
  if (a > c) return { error: "Accumulated depreciation can't be more than the original cost." };
  const nbv = c - a, gain = p - nbv;
  const lines = [
    { account: "Cash", dr: p, cr: 0 },
    { account: "Accumulated Depreciation", dr: a, cr: 0 },
    { account: "Loss on Disposal", dr: gain < 0 ? -gain : 0, cr: 0 },
    { account: "Fixed Asset (original cost)", dr: 0, cr: c },
    { account: "Gain on Disposal", dr: 0, cr: gain > 0 ? gain : 0 },
  ].filter((l) => l.dr || l.cr).map((l) => ({ account: l.account, dr: l.dr / 100, cr: l.cr / 100 }));
  const total = Math.max(c, p + a);
  return { nbv: nbv / 100, gain: gain / 100, total: total / 100, lines };
}

const money = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Tab-separated, so it pastes into Excel as three columns.
export function entryAsText(r) {
  const rows = r.lines.map((l) => [l.account, l.dr ? l.dr.toFixed(2) : "", l.cr ? l.cr.toFixed(2) : ""]);
  return [["Account", "DR", "CR"], ...rows, ["Total", r.total.toFixed(2), r.total.toFixed(2)]].map((x) => x.join("\t")).join("\n");
}

// "$42,000.50" and "42000.5" are read; "1.000,50", "0x10" and "42k" are refused rather than guessed at.
export function parseAmount(text) {
  const s = String(text).trim().replace(/^\$\s*/, "");
  return /^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(s) ? Number(s.replace(/,/g, "")) : NaN;
}

export function mount(root) {
  const $ = (s) => root.querySelector(s);
  const track = (name) => { if (window.gtag) { try { window.gtag("event", name, { page: location.pathname }); } catch (e) {} } };
  let last = null;
  $("form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const val = (n) => parseAmount($(`[name=${n}]`).value);
    const r = disposalEntry({ cost: val("cost"), accumulated: val("accumulated"), proceeds: val("proceeds") });
    $(".calc-err").textContent = r.error || "";
    $(".calc-results").classList.toggle("show", !r.error);
    last = r.error ? null : r;
    if (r.error) return;
    $("[data-nbv]").textContent = "$" + money(r.nbv);
    $("[data-gain]").textContent = "$" + money(Math.abs(r.gain));
    $("[data-gain-label]").textContent = r.gain > 0 ? "Gain on disposal" : r.gain < 0 ? "Loss on disposal" : "No gain or loss";
    const body = $("tbody"); body.replaceChildren();
    for (const l of r.lines) {
      const tr = body.insertRow();
      tr.insertCell().textContent = l.account;
      tr.insertCell().textContent = l.dr ? money(l.dr) : "";
      tr.insertCell().textContent = l.cr ? money(l.cr) : "";
      if (l.cr) tr.className = "kd-je-cr";
    }
    for (const td of root.querySelectorAll("[data-total]")) td.textContent = money(r.total);
    $("[data-copy]").textContent = "Copy for Excel";
    track("disposal_calc_run");
  });
  $("form").addEventListener("input", () => { last = null; $(".calc-results").classList.remove("show"); });
  $("[data-copy]").addEventListener("click", async () => {
    if (!last) return;
    try { await navigator.clipboard.writeText(entryAsText(last)); $("[data-copy]").textContent = "Copied"; track("disposal_calc_copy"); }
    catch (e) { $("[data-copy]").textContent = "Copying is blocked in this browser"; }
  });
}
