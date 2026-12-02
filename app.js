'use strict';

// ---------- Function selectors (from this project's own compiled contracts — never change) ----------
const NFT_MINT_SELECTOR = '0x1249c58b';    // mint()
const TOKEN_MINT_SELECTOR = '0xa0712d68';  // mint(uint256)

// ---------- Tiny amount helper (avoids pulling in a full BigNumber/ethers library) ----------
function parseUnits18(input) {
  const str = String(input).trim();
  if (!str || str.startsWith('-')) throw new Error('Invalid amount.');
  let [whole, frac = ''] = str.split('.');
  whole = whole.replace(/\D/g, '') || '0';
  frac = (frac.replace(/\D/g, '') + '0'.repeat(18)).slice(0, 18);
  return BigInt(whole) * 10n ** 18n + BigInt(frac || '0');
}
function toHex32(value) {
  return value.toString(16).padStart(64, '0');
}

// ---------- UI Helpers ----------
let toastTimer = null;
function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

async function copyText(value, label = 'Copied to clipboard') {
  try {
    await navigator.clipboard.writeText(value);
    showToast(label);
  } catch {
    showToast('Copy failed — please copy manually.');
  }
}

function shortAddress(addr) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : '';
}

// ---------- 48h Mint Window & Browser Mint Memory ----------
const MINT_WINDOW_MS = 48 * 60 * 60 * 1000;
const STORAGE_WINDOWS_KEY = 'vault_mint_windows_v1';
const STORAGE_MINTED_KEY = 'vault_minted_lots_v1';

function readStorageJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch {
    return {};
  }
}
function writeStorageJson(key, obj) {
  try {
    localStorage.setItem(key, JSON.stringify(obj));
  } catch {
    // ignore quota/private-mode errors
  }
}

function getEntryDeadline(entry) {
  if (entry.mintEnd) return new Date(entry.mintEnd).getTime();
  if (entry.mintStart) return new Date(entry.mintStart).getTime() + MINT_WINDOW_MS;
  const windows = readStorageJson(STORAGE_WINDOWS_KEY);
  if (!windows[entry.contractId]) {
    windows[entry.contractId] = Date.now() + MINT_WINDOW_MS;
    writeStorageJson(STORAGE_WINDOWS_KEY, windows);
  }
  return windows[entry.contractId];
}

function getRemainingMs(entry) {
  return Math.max(0, getEntryDeadline(entry) - Date.now());
}

function isWindowExpired(entry) {
  return getRemainingMs(entry) <= 0;
}

function formatRemaining(ms) {
  if (ms <= 0) return 'Mint Closed';
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hours >= 1) return `${hours}h ${String(mins).padStart(2, '0')}m left`;
  const secs = totalSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s left`;
}

function getMintedRecord(entry) {
  const minted = readStorageJson(STORAGE_MINTED_KEY);
  const rec = minted[entry.contractId];
  if (!rec) return null;
  const deadline = rec.expiresAt || getEntryDeadline(entry);
  if (Date.now() >= deadline) {
    delete minted[entry.contractId];
    writeStorageJson(STORAGE_MINTED_KEY, minted);
    return null;
  }
  return rec;
}

function isMintedHidden(entry) {
  return !!getMintedRecord(entry);
}

function markMinted(entry, txHash) {
  const minted = readStorageJson(STORAGE_MINTED_KEY);
  minted[entry.contractId] = {
    mintedAt: Date.now(),
    expiresAt: getEntryDeadline(entry),
    txHash: txHash || ''
  };
  writeStorageJson(STORAGE_MINTED_KEY, minted);
}

// ---------- Data ----------
let SITE_DATA = null;
async function loadData() {
  const res = await fetch('data.json', { cache: 'no-store' });
  SITE_DATA = await res.json();
  document.querySelectorAll('[data-bind="siteTitle"]').forEach((el) => {
    el.textContent = SITE_DATA.settings.siteTitle;
  });
  document.querySelectorAll('[data-bind="tagline"]').forEach((el) => {
    el.textContent = SITE_DATA.settings.tagline;
  });
  document.title = `${SITE_DATA.settings.siteTitle} — On-Chain Collectibles on Ink`;
  const metricCount = document.getElementById('metric-count');
  if (metricCount) metricCount.textContent = String(SITE_DATA.entries.length);
}

// ---------- EIP-6963 multi-wallet discovery ----------
const discoveredProviders = []; // { info: {uuid,name,icon,rdns}, provider }
window.addEventListener('eip6963:announceProvider', (event) => {
  if (!discoveredProviders.some((p) => p.info.uuid === event.detail.info.uuid)) {
    discoveredProviders.push(event.detail);
  }
});
window.dispatchEvent(new Event('eip6963:requestProvider'));

let activeProvider = null;
let activeAccount = null;

async function pickProvider() {
  await new Promise((r) => setTimeout(r, 150));
  if (discoveredProviders.length === 1) return discoveredProviders[0].provider;
  if (discoveredProviders.length > 1) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'wallet-picker-overlay';
      overlay.innerHTML = `<div class="wallet-picker">
        <p>Choose a wallet</p>
        ${discoveredProviders.map((p, i) => `<button data-i="${i}">${p.info.name}</button>`).join('')}
      </div>`;
      overlay.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-i]');
        if (btn) {
          document.body.removeChild(overlay);
          resolve(discoveredProviders[Number(btn.dataset.i)].provider);
        } else if (e.target === overlay) {
          document.body.removeChild(overlay);
          resolve(null);
        }
      });
      document.body.appendChild(overlay);
    });
  }
  return window.ethereum || null;
}

async function connectWallet() {
  const provider = await pickProvider();
  if (!provider) {
    alert('No browser wallet found. Install MetaMask, Rabby, or a similar extension.');
    return null;
  }
  const accounts = await provider.request({ method: 'eth_requestAccounts' });
  activeProvider = provider;
  activeAccount = accounts[0];
  updateConnectButtons();
  showToast(`Connected: ${shortAddress(activeAccount)}`);
  return activeAccount;
}

let currentPieceEntry = null;

function syncMintButtonState(entry) {
  const mintConnectBtn = document.getElementById('mint-connect-btn');
  const mintActionBtn = document.getElementById('mint-action-btn');
  if (!mintConnectBtn || !mintActionBtn) return;

  const minted = entry && isMintedHidden(entry);
  const expired = entry && isWindowExpired(entry);

  if (minted) {
    mintConnectBtn.style.display = 'none';
    mintActionBtn.style.display = 'inline-flex';
    mintActionBtn.disabled = true;
    mintActionBtn.textContent = 'Minted ✓';
    return;
  }
  if (expired) {
    mintConnectBtn.style.display = 'none';
    mintActionBtn.style.display = 'inline-flex';
    mintActionBtn.disabled = true;
    mintActionBtn.textContent = 'Minting Closed (48h Ended)';
    return;
  }

  mintActionBtn.disabled = false;
  mintActionBtn.textContent = 'Mint Collectible';
  if (activeAccount) {
    mintConnectBtn.style.display = 'none';
    mintActionBtn.style.display = 'inline-flex';
  } else {
    mintConnectBtn.style.display = 'inline-flex';
    mintActionBtn.style.display = 'none';
  }
}

function updateConnectButtons() {
  const label = activeAccount ? shortAddress(activeAccount) : 'Connect wallet';
  const connectBtn = document.getElementById('connect-btn');
  if (connectBtn) {
    connectBtn.textContent = label;
    connectBtn.classList.toggle('connected', !!activeAccount);
  }
  syncMintButtonState(currentPieceEntry);
}

document.getElementById('connect-btn').addEventListener('click', () => connectWallet());
document.getElementById('mint-connect-btn').addEventListener('click', () => connectWallet());

// ---------- Network switch/add ----------
async function ensureChain(entry) {
  const currentHex = await activeProvider.request({ method: 'eth_chainId' });
  const desiredHex = '0x' + entry.chainId.toString(16);
  if (currentHex.toLowerCase() === desiredHex.toLowerCase()) return;
  try {
    await activeProvider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: desiredHex }] });
  } catch (switchErr) {
    if (switchErr && switchErr.code === 4902) {
      await activeProvider.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: desiredHex,
          chainName: entry.networkName,
          rpcUrls: [entry.rpcUrl],
          nativeCurrency: { name: entry.currencySymbol, symbol: entry.currencySymbol, decimals: 18 },
          blockExplorerUrls: entry.explorerUrl ? [entry.explorerUrl] : []
        }]
      });
    } else {
      throw switchErr;
    }
  }
}

// ---------- Mint ----------
async function mint(entry) {
  const statusEl = document.getElementById('mint-status');
  const actionBtn = document.getElementById('mint-action-btn');
  if (isMintedHidden(entry) || isWindowExpired(entry)) {
    syncMintButtonState(entry);
    return;
  }
  statusEl.className = 'mint-status';
  statusEl.textContent = '';
  actionBtn.disabled = true;
  try {
    await ensureChain(entry);
    const data = entry.kind === 'nft'
      ? NFT_MINT_SELECTOR
      : TOKEN_MINT_SELECTOR + toHex32(parseUnits18(entry.mintAmount));

    statusEl.textContent = 'Confirm the transaction in your wallet...';
    const txHash = await activeProvider.request({
      method: 'eth_sendTransaction',
      params: [{ from: activeAccount, to: entry.address, data }]
    });
    markMinted(entry, txHash);
    statusEl.className = 'mint-status success';
    statusEl.innerHTML = entry.explorerUrl
      ? `Submitted — <a href="${entry.explorerUrl}/tx/${txHash}" target="_blank" rel="noopener">view transaction on Ink Explorer ↗</a> (hidden from catalog for this 48h window)`
      : `Submitted — ${txHash}`;
  } catch (err) {
    statusEl.className = 'mint-status error';
    statusEl.textContent = err?.message || 'Something went wrong sending that transaction.';
  } finally {
    syncMintButtonState(entry);
  }
}

// ---------- Routing & Rendering ----------
function render() {
  const hash = location.hash || '#/';
  const pieceMatch = hash.match(/^#\/piece\/(.+)$/);
  if (pieceMatch) {
    renderPiece(pieceMatch[1]);
  } else {
    renderCatalog();
  }
}

function renderCatalogCards(entries) {
  const grid = document.getElementById('catalog-grid');
  const emptyNote = document.getElementById('catalog-empty');
  grid.innerHTML = '';
  emptyNote.style.display = entries.length ? 'none' : '';

  entries.forEach((entry, cardIdx) => {
    const idx = SITE_DATA.entries.indexOf(entry);
    const remMs = getRemainingMs(entry);
    const expired = remMs <= 0;
    const a = document.createElement('a');
    a.href = `#/piece/${entry.contractId}`;
    a.className = 'catalog-card';
    a.style.setProperty('--stagger', String(cardIdx));
    a.innerHTML = `
      <div class="card-top">
        <span class="lot-number">Lot ${String(idx + 1).padStart(3, '0')}</span>
        <span class="symbol-badge">${entry.symbol}</span>
      </div>
      ${entry.imageFile ? `<img src="assets/${entry.imageFile}" alt="${entry.title}" loading="lazy" />` : ''}
      <span class="card-title">${entry.title}</span>
      <span class="card-desc">${entry.description || 'Verified on-chain collectible on Ink Mainnet.'}</span>
      <div class="card-footer">
        <span class="window-pill ${expired ? 'ended' : ''}" data-window-id="${entry.contractId}">${formatRemaining(remMs)}</span>
        <span class="card-cta">${expired ? 'View Lot →' : 'Inspect &amp; Mint →'}</span>
      </div>
    `;
    grid.appendChild(a);
  });
}

function renderContractsTable() {
  const tbody = document.getElementById('contracts-tbody');
  if (!tbody || tbody.dataset.populated === 'true') return;
  tbody.innerHTML = SITE_DATA.entries.map((entry, i) => `
    <tr>
      <td><code>Lot ${String(i + 1).padStart(3, '0')}</code></td>
      <td><a href="#/piece/${entry.contractId}" class="table-link">${entry.title}</a></td>
      <td><code>${entry.symbol}</code></td>
      <td>${entry.networkName} (${entry.chainId})</td>
      <td>
        <span class="addr-cell">
          <code>${shortAddress(entry.address)}</code>
          <button type="button" class="btn-copy" data-copy="${entry.address}">Copy</button>
        </span>
      </td>
      <td><a href="${entry.explorerUrl}/address/${entry.address}" target="_blank" rel="noopener" class="table-link">Explorer ↗</a></td>
    </tr>
  `).join('');
  tbody.dataset.populated = 'true';
}

function renderCatalog() {
  currentPieceEntry = null;
  document.getElementById('view-catalog').style.display = '';
  document.getElementById('view-piece').style.display = 'none';
  const visibleEntries = SITE_DATA.entries.filter((e) => !isMintedHidden(e));
  const metricCount = document.getElementById('metric-count');
  if (metricCount) metricCount.textContent = String(visibleEntries.length);

  const query = (document.getElementById('catalog-search')?.value || '').trim().toLowerCase();
  const filtered = query
    ? visibleEntries.filter((e) =>
        e.title.toLowerCase().includes(query) ||
        e.symbol.toLowerCase().includes(query) ||
        (e.description || '').toLowerCase().includes(query)
      )
    : visibleEntries;

  const emptyNote = document.getElementById('catalog-empty');
  if (emptyNote) {
    emptyNote.textContent = visibleEntries.length === 0
      ? 'All collections have been minted for the current 48-hour window.'
      : 'No collections match your search.';
  }
  renderCatalogCards(filtered);
  renderContractsTable();
}

function renderPiece(contractId) {
  const entry = SITE_DATA.entries.find((e) => e.contractId === contractId);
  if (!entry) { location.hash = '#/'; return; }
  currentPieceEntry = entry;
  document.getElementById('view-catalog').style.display = 'none';
  document.getElementById('view-piece').style.display = '';
  window.scrollTo({ top: 0, behavior: 'instant' });

  const index = SITE_DATA.entries.indexOf(entry);
  document.getElementById('piece-lot').textContent = `Lot ${String(index + 1).padStart(3, '0')}`;
  document.getElementById('piece-title').textContent = entry.title;
  document.getElementById('piece-meta').textContent =
    `${entry.kind === 'nft' ? 'Collectible' : 'Token'} · ${entry.networkName} Mainnet · ${entry.symbol}`;
  document.getElementById('piece-desc').textContent = entry.description || '';

  const img = document.getElementById('piece-image');
  img.src = entry.imageFile ? `assets/${entry.imageFile}` : '';
  img.alt = entry.title;

  document.getElementById('piece-address').textContent = shortAddress(entry.address);
  document.getElementById('piece-copy-btn').onclick = () => copyText(entry.address, 'Contract address copied');
  document.getElementById('piece-chain').textContent = `${entry.networkName} (${entry.chainId})`;
  document.getElementById('piece-method').textContent =
    entry.kind === 'nft' ? `mint() · ${NFT_MINT_SELECTOR}` : `mint(uint256) · ${TOKEN_MINT_SELECTOR}`;
  const pieceWindowEl = document.getElementById('piece-window');
  if (pieceWindowEl) pieceWindowEl.textContent = formatRemaining(getRemainingMs(entry));
  document.getElementById('piece-explorer-link').href = `${entry.explorerUrl}/address/${entry.address}`;

  const statusEl = document.getElementById('mint-status');
  const mintedRec = getMintedRecord(entry);
  if (mintedRec) {
    statusEl.className = 'mint-status success';
    statusEl.innerHTML = mintedRec.txHash && entry.explorerUrl
      ? `Already minted — <a href="${entry.explorerUrl}/tx/${mintedRec.txHash}" target="_blank" rel="noopener">view transaction on Ink Explorer ↗</a>`
      : 'Already minted in this browser during the 48-hour window.';
  } else if (isWindowExpired(entry)) {
    statusEl.className = 'mint-status error';
    statusEl.textContent = 'The 48-hour minting window for this collection has ended.';
  } else {
    statusEl.textContent = '';
    statusEl.className = 'mint-status';
  }

  updateConnectButtons();
  document.getElementById('mint-action-btn').onclick = () => mint(entry);
}

setInterval(() => {
  if (!SITE_DATA) return;
  document.querySelectorAll('[data-window-id]').forEach((el) => {
    const entry = SITE_DATA.entries.find((e) => e.contractId === el.dataset.windowId);
    if (!entry) return;
    const remMs = getRemainingMs(entry);
    el.textContent = formatRemaining(remMs);
    el.classList.toggle('ended', remMs <= 0);
  });
  if (currentPieceEntry) {
    const pieceWindowEl = document.getElementById('piece-window');
    if (pieceWindowEl) pieceWindowEl.textContent = formatRemaining(getRemainingMs(currentPieceEntry));
    syncMintButtonState(currentPieceEntry);
  }
}, 15000);

// ---------- Search, Copy & Smooth Section Navigation ----------
document.getElementById('catalog-search')?.addEventListener('input', () => {
  if (!location.hash.startsWith('#/piece/')) renderCatalog();
});

document.addEventListener('click', (e) => {
  const copyBtn = e.target.closest('[data-copy]');
  if (copyBtn) {
    copyText(copyBtn.dataset.copy, `Copied: ${copyBtn.dataset.copy}`);
    return;
  }
  const scrollLink = e.target.closest('[data-scroll]');
  if (scrollLink) {
    e.preventDefault();
    const targetId = scrollLink.dataset.scroll;
    const scrollToTarget = () => {
      const el = document.getElementById(targetId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    if (location.hash.startsWith('#/piece/')) {
      location.hash = '#/';
      setTimeout(scrollToTarget, 60);
    } else {
      scrollToTarget();
    }
  }
});

window.addEventListener('hashchange', render);

function initScrollReveal() {
  const targets = document.querySelectorAll('.section, .step-card, .security-card, .faq-item, .help-card');
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((item) => {
      if (item.isIntersecting) {
        item.target.classList.add('reveal-visible');
        io.unobserve(item.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

  targets.forEach((el) => {
    el.classList.add('reveal');
    io.observe(el);
  });
}

loadData().then(() => {
  render();
  initScrollReveal();
});
