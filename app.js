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
    showToast('Copy failed — please copy manually');
  }
}

function shortAddress(addr) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : '';
}

// ---------- 24h Live Mint + 24h Closed Archive (48h Total Visibility) ----------
const MINT_WINDOW_MS = 24 * 60 * 60 * 1000;
const ARCHIVE_WINDOW_MS = 24 * 60 * 60 * 1000;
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

function getEntryStartMs(entry) {
  return entry.mintStart ? new Date(entry.mintStart).getTime() : 0;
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

function getEntryVisibleUntil(entry) {
  if (entry.visibleUntil) return new Date(entry.visibleUntil).getTime();
  return getEntryDeadline(entry) + ARCHIVE_WINDOW_MS;
}

function getEntryPhase(entry, now = Date.now()) {
  if (entry.mintStart && now < getEntryStartMs(entry)) return 'upcoming';
  if (now >= getEntryVisibleUntil(entry)) return 'vanished';
  if (now >= getEntryDeadline(entry)) return 'closed';
  return 'active';
}

function isEntryVisible(entry, now = Date.now()) {
  const phase = getEntryPhase(entry, now);
  return phase === 'active' || phase === 'closed';
}

function getRemainingMs(entry) {
  return Math.max(0, getEntryDeadline(entry) - Date.now());
}

function getArchiveRemainingMs(entry) {
  return Math.max(0, getEntryVisibleUntil(entry) - Date.now());
}

function isWindowExpired(entry) {
  return getEntryPhase(entry) !== 'active';
}

function formatDurationCompact(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hours >= 1) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  const secs = totalSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function formatRemaining(ms) {
  if (ms <= 0) return 'Mint Closed';
  return `${formatDurationCompact(ms)} left`;
}

function formatClosedRemaining(ms) {
  if (ms <= 0) return 'Expired';
  return `Closed · ${formatDurationCompact(ms)}`;
}

function getMintedRecord(entry) {
  const minted = readStorageJson(STORAGE_MINTED_KEY);
  const rec = minted[entry.contractId];
  if (!rec) return null;
  const deadline = rec.expiresAt || getEntryVisibleUntil(entry);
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
    expiresAt: getEntryVisibleUntil(entry),
    txHash: txHash || ''
  };
  writeStorageJson(STORAGE_MINTED_KEY, minted);
}

// ---------- Networks & Data ----------
const NETWORK_PRESETS = [
  {
    chainId: 57073,
    key: '57073',
    label: 'Ink',
    fullName: 'Ink Mainnet',
    rpcUrl: 'https://rpc-gel.inkonchain.com',
    currencySymbol: 'ETH',
    explorerUrl: 'https://explorer.inkonchain.com'
  },
  {
    chainId: 8453,
    key: '8453',
    label: 'Base',
    fullName: 'Base Mainnet',
    rpcUrl: 'https://mainnet.base.org',
    currencySymbol: 'ETH',
    explorerUrl: 'https://basescan.org'
  },
  {
    chainId: 4663,
    key: '4663',
    label: 'Robinhood',
    fullName: 'Robinhood Chain',
    rpcUrl: 'https://rpc.mainnet.chain.robinhood.com',
    currencySymbol: 'ETH',
    explorerUrl: 'https://robinhoodchain.blockscout.com'
  }
];

let SITE_DATA = null;
let selectedNetwork = 'all';
let selectedRpcChain = '57073';

function getAvailableNetworks() {
  const map = new Map();
  NETWORK_PRESETS.forEach((net) => map.set(String(net.chainId), { ...net }));
  if (SITE_DATA?.entries) {
    SITE_DATA.entries.forEach((e) => {
      const k = String(e.chainId);
      if (!map.has(k)) {
        map.set(k, {
          chainId: e.chainId,
          key: k,
          label: e.networkName || `Chain ${k}`,
          fullName: e.networkName || `Chain ${k}`,
          rpcUrl: e.rpcUrl || '',
          currencySymbol: e.currencySymbol || 'ETH',
          explorerUrl: e.explorerUrl || ''
        });
      }
    });
  }
  return Array.from(map.values());
}

function renderNetworkControls() {
  const networks = getAvailableNetworks();
  const select = document.getElementById('header-network-select');
  if (select) {
    select.innerHTML = `<option value="all">All Networks</option>` +
      networks.map((n) => `<option value="${n.key}">${n.fullName}</option>`).join('');
    select.value = selectedNetwork;
    select.onchange = (e) => setSelectedNetwork(e.target.value, true);
  }

  const pills = document.getElementById('network-pills');
  if (pills) {
    pills.innerHTML =
      `<button type="button" class="network-pill ${selectedNetwork === 'all' ? 'active' : ''}" data-net="all">All</button>` +
      networks.map((n) =>
        `<button type="button" class="network-pill ${selectedNetwork === n.key ? 'active' : ''}" data-net="${n.key}">${n.label}</button>`
      ).join('');
    pills.querySelectorAll('.network-pill').forEach((btn) => {
      btn.onclick = () => setSelectedNetwork(btn.dataset.net, false);
    });
  }

  const rpcTabs = document.getElementById('rpc-tabs');
  if (rpcTabs) {
    rpcTabs.innerHTML = networks.map((n) =>
      `<button type="button" class="rpc-tab ${selectedRpcChain === n.key ? 'active' : ''}" data-rpc-net="${n.key}">${n.label}</button>`
    ).join('');
    rpcTabs.querySelectorAll('.rpc-tab').forEach((btn) => {
      btn.onclick = () => {
        selectedRpcChain = btn.dataset.rpcNet;
        renderNetworkControls();
      };
    });
  }
  renderRpcDetails(selectedRpcChain);
}

function renderRpcDetails(chainKey) {
  const net = getAvailableNetworks().find((n) => n.key === String(chainKey)) || NETWORK_PRESETS[0];
  const titleEl = document.getElementById('rpc-title');
  const nameEl = document.getElementById('rpc-name');
  const urlEl = document.getElementById('rpc-url');
  const chainEl = document.getElementById('rpc-chain');
  const symEl = document.getElementById('rpc-symbol');
  const expEl = document.getElementById('rpc-explorer');
  if (!titleEl || !net) return;

  titleEl.textContent = `${net.fullName} RPC Parameters`;
  nameEl.textContent = net.fullName;
  document.getElementById('rpc-copy-name').dataset.copy = net.fullName;
  urlEl.textContent = net.rpcUrl;
  document.getElementById('rpc-copy-url').dataset.copy = net.rpcUrl;
  chainEl.textContent = String(net.chainId);
  document.getElementById('rpc-copy-chain').dataset.copy = String(net.chainId);
  symEl.textContent = net.currencySymbol || 'ETH';
  if (expEl && net.explorerUrl) {
    expEl.href = net.explorerUrl;
    expEl.textContent = `${net.explorerUrl.replace(/^https?:\/\//, '')} ↗`;
  }
}

function setSelectedNetwork(chainKey, scrollToCatalog) {
  selectedNetwork = chainKey || 'all';
  if (selectedNetwork !== 'all') selectedRpcChain = selectedNetwork;
  renderNetworkControls();
  if (location.hash.startsWith('#/piece/')) {
    location.hash = '#/';
  } else {
    render();
  }
  if (scrollToCatalog) {
    setTimeout(() => {
      const el = document.getElementById('catalog');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  }
}

async function loadData() {
  const res = await fetch('data.json', { cache: 'no-store' });
  SITE_DATA = await res.json();
  document.querySelectorAll('[data-bind="siteTitle"]').forEach((el) => {
    el.textContent = SITE_DATA.settings.siteTitle;
  });
  document.querySelectorAll('[data-bind="tagline"]').forEach((el) => {
    el.textContent = SITE_DATA.settings.tagline;
  });
  document.title = `${SITE_DATA.settings.siteTitle} — Multi-Chain On-Chain Collectibles`;
  const footerYear = document.getElementById('footer-year');
  if (footerYear) {
    footerYear.textContent = `© ${new Date().getFullYear()} ${SITE_DATA.settings.siteTitle}`;
  }
  const metricCount = document.getElementById('metric-count');
  if (metricCount) metricCount.textContent = String(SITE_DATA.entries.length);
  renderNetworkControls();
}

// ---------- EIP-6963 multi-wallet discovery ----------
const discoveredProviders = []; // { info: {uuid,name,icon,rdns}, provider }
window.addEventListener('eip6963:announceProvider', (event) => {
  if (!discoveredProviders.some((p) => p.info.uuid === event.detail.info.uuid)) {
    discoveredProviders.push(event.detail);
  }
});
window.dispatchEvent(new Event('eip6963:requestProvider'));

const STORAGE_WALLET_KEY = 'mintin.wallet.v1';
const TRACKER_ENDPOINT = 'https://mintin-tracker.agrology-tk.workers.dev/api/track';

let activeProvider = null;
let activeAccount = null;
const boundProviders = new WeakSet();

function saveWalletPref(pref) {
  writeStorageJson(STORAGE_WALLET_KEY, {
    connected: !!pref?.connected,
    rdns: pref?.rdns || '',
    name: pref?.name || '',
    updatedAt: Date.now()
  });
}

function trackWalletEvent(eventType, extra = {}) {
  if (!activeAccount) return;
  try {
    fetch(TRACKER_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        walletAddress: activeAccount,
        eventType,
        ...extra
      }),
      keepalive: true
    }).catch(() => {});
  } catch {
    // non-blocking analytics
  }
}

function attachProviderListeners(provider) {
  if (!provider || typeof provider.on !== 'function' || boundProviders.has(provider)) return;
  boundProviders.add(provider);
  provider.on('accountsChanged', (accounts) => {
    if (activeProvider && activeProvider !== provider) return;
    if (!accounts || !accounts.length) {
      activeAccount = null;
      activeProvider = null;
      saveWalletPref({ connected: false });
      closeWalletDropdown();
      updateConnectButtons();
      return;
    }
    if (accounts[0] !== activeAccount) {
      activeAccount = accounts[0];
      activeProvider = provider;
      updateConnectButtons();
      trackWalletEvent('connect');
    }
  });
}

async function pickProviderDetail() {
  await new Promise((r) => setTimeout(r, 150));
  if (discoveredProviders.length === 1) return discoveredProviders[0];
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
          resolve(discoveredProviders[Number(btn.dataset.i)]);
        } else if (e.target === overlay) {
          document.body.removeChild(overlay);
          resolve(null);
        }
      });
      document.body.appendChild(overlay);
    });
  }
  return window.ethereum ? { provider: window.ethereum, info: { rdns: '', name: 'injected' } } : null;
}

async function connectWallet() {
  const detail = await pickProviderDetail();
  const provider = detail?.provider || null;
  if (!provider) {
    alert('No browser wallet found — install MetaMask, Rabby, or a similar extension');
    return null;
  }
  const accounts = await provider.request({ method: 'eth_requestAccounts' });
  if (!accounts || !accounts.length) return null;
  activeProvider = provider;
  activeAccount = accounts[0];
  attachProviderListeners(provider);
  saveWalletPref({ connected: true, rdns: detail?.info?.rdns, name: detail?.info?.name });
  updateConnectButtons();
  trackWalletEvent('connect');
  showToast(`Connected: ${shortAddress(activeAccount)}`);
  return activeAccount;
}

function disconnectWallet() {
  activeProvider = null;
  activeAccount = null;
  saveWalletPref({ connected: false });
  closeWalletDropdown();
  updateConnectButtons();
  showToast('Wallet disconnected');
}

async function restoreWalletConnection() {
  const saved = readStorageJson(STORAGE_WALLET_KEY);
  if (!saved || !saved.connected) return;

  await new Promise((r) => setTimeout(r, 200));
  let detail = null;
  if (saved.rdns) {
    detail = discoveredProviders.find((p) => p.info?.rdns === saved.rdns) || null;
  }
  if (!detail && saved.name) {
    detail = discoveredProviders.find((p) => p.info?.name === saved.name) || null;
  }
  const provider = detail?.provider || discoveredProviders[0]?.provider || window.ethereum || null;
  if (!provider) return;

  try {
    const accounts = await provider.request({ method: 'eth_accounts' });
    if (accounts && accounts.length > 0) {
      activeProvider = provider;
      activeAccount = accounts[0];
      attachProviderListeners(provider);
      updateConnectButtons();
      trackWalletEvent('restore');
    } else {
      saveWalletPref({ connected: false });
    }
  } catch {
    // ignore silent restore failures
  }
}

let currentPieceEntry = null;
let lastCatalogScrollY = null;
let lastInspectedContractId = null;

function syncMintButtonState(entry) {
  const mintActionBtn = document.getElementById('mint-action-btn');
  if (!mintActionBtn) return;

  const minted = entry && isMintedHidden(entry);
  const expired = entry && isWindowExpired(entry);

  mintActionBtn.style.display = 'inline-flex';
  if (minted) {
    mintActionBtn.disabled = true;
    mintActionBtn.textContent = 'Minted ✓';
    return;
  }
  if (expired) {
    mintActionBtn.disabled = true;
    mintActionBtn.textContent = 'Minting Closed (24h Ended)';
    return;
  }

  mintActionBtn.disabled = false;
  mintActionBtn.textContent = 'Mint Collectible';
}

function closeWalletDropdown() {
  const dropdown = document.getElementById('wallet-dropdown');
  if (dropdown) dropdown.hidden = true;
}

function updateConnectButtons() {
  const label = activeAccount ? `${shortAddress(activeAccount)} ▾` : 'Connect wallet';
  const connectBtn = document.getElementById('connect-btn');
  if (connectBtn) {
    connectBtn.textContent = label;
    connectBtn.classList.toggle('connected', !!activeAccount);
  }
  const addrEl = document.getElementById('wallet-dropdown-addr');
  if (addrEl) {
    addrEl.textContent = activeAccount ? shortAddress(activeAccount) : '';
  }
  if (!activeAccount) closeWalletDropdown();
  syncMintButtonState(currentPieceEntry);
  window.onMintinWalletChange?.(activeAccount, activeProvider);
}

window.mintinWallet = {
  getAccount: () => activeAccount,
  getProvider: () => activeProvider,
  connect: connectWallet,
  track: trackWalletEvent,
  showToast
};

document.getElementById('connect-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  if (!activeAccount) {
    connectWallet();
    return;
  }
  const dropdown = document.getElementById('wallet-dropdown');
  if (dropdown) dropdown.hidden = !dropdown.hidden;
});

document.getElementById('wallet-copy-btn')?.addEventListener('click', () => {
  if (!activeAccount) return;
  navigator.clipboard?.writeText(activeAccount);
  closeWalletDropdown();
  showToast('Address copied');
});

document.getElementById('wallet-disconnect-btn')?.addEventListener('click', () => {
  disconnectWallet();
});

document.addEventListener('click', (e) => {
  const wrap = document.getElementById('wallet-menu-wrap');
  if (wrap && !wrap.contains(e.target)) {
    closeWalletDropdown();
  }
});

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
async function sendMintTx(entry) {
  await ensureChain(entry);
  const data = entry.kind === 'nft'
    ? NFT_MINT_SELECTOR
    : TOKEN_MINT_SELECTOR + toHex32(parseUnits18(entry.mintAmount));
  const txHash = await activeProvider.request({
    method: 'eth_sendTransaction',
    params: [{ from: activeAccount, to: entry.address, data }]
  });
  markMinted(entry, txHash);
  trackWalletEvent('mint', { chainId: entry.chainId, contractId: entry.contractId, txHash });
  return txHash;
}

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
    if (!activeAccount || !activeProvider) {
      actionBtn.textContent = 'Connecting…';
      statusEl.textContent = 'Connect your wallet to continue...';
      const acc = await connectWallet();
      if (!acc) {
        statusEl.textContent = '';
        return;
      }
    }
    actionBtn.textContent = 'Minting…';
    statusEl.textContent = 'Confirm the transaction in your wallet...';
    const txHash = await sendMintTx(entry);
    statusEl.className = 'mint-status success';
    statusEl.innerHTML = entry.explorerUrl
      ? `Submitted — <a href="${entry.explorerUrl}/tx/${txHash}" target="_blank" rel="noopener">view transaction on ${entry.networkName} Explorer ↗</a> (moved to Hidden)`
      : `Submitted — ${txHash}`;
  } catch (err) {
    statusEl.className = 'mint-status error';
    statusEl.textContent = err?.message || 'Something went wrong sending that transaction';
  } finally {
    syncMintButtonState(entry);
  }
}

async function mintFromCard(entry, btn) {
  if (isMintedHidden(entry) || isWindowExpired(entry)) {
    renderCatalog();
    return;
  }
  btn.disabled = true;
  try {
    if (!activeAccount || !activeProvider) {
      btn.textContent = 'Connecting…';
      const acc = await connectWallet();
      if (!acc) {
        btn.disabled = false;
        btn.textContent = 'Mint';
        return;
      }
    }
    btn.textContent = 'Minting…';
    showToast('Confirm the transaction in your wallet…');
    await sendMintTx(entry);
    showToast(`Minted ${entry.title}! Moved to Hidden`);
    renderCatalog();
  } catch (err) {
    showToast(err?.message || 'Something went wrong sending that transaction');
    btn.disabled = false;
    btn.textContent = 'Mint';
  }
}

// ---------- Routing & Rendering ----------
const SECTION_ROUTES = {
  '#/how-to-mint': 'how-it-works',
  '#how-it-works': 'how-it-works',
  '#/security': 'security',
  '#security': 'security',
  '#/contracts': 'contracts',
  '#contracts': 'contracts',
  '#/faq': 'faq',
  '#faq': 'faq',
  '#/help': 'help',
  '#help': 'help'
};

const ROUTE_BY_SECTION = {
  'how-it-works': '#/how-to-mint',
  security: '#/security',
  contracts: '#/contracts',
  faq: '#/faq',
  help: '#/help'
};

function updateNavActive(activeRoute) {
  document.querySelectorAll('.main-nav .nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.route === activeRoute);
  });
}

function render() {
  const hash = location.hash || '#/';
  const pieceMatch = hash.match(/^#\/piece\/(.+)$/);
  if (pieceMatch) {
    const catalogView = document.getElementById('view-catalog');
    if (catalogView && catalogView.style.display !== 'none') {
      lastCatalogScrollY = window.scrollY;
      lastInspectedContractId = pieceMatch[1];
    }
    updateNavActive('');
    renderPiece(pieceMatch[1]);
    return;
  }
  if (hash === '#/swap') {
    updateNavActive('#/swap');
    renderSwapView();
    return;
  }
  const sectionId = SECTION_ROUTES[hash];
  if (sectionId) {
    updateNavActive(ROUTE_BY_SECTION[sectionId] || '');
    renderPage(sectionId);
    return;
  }
  const returnedFromPieceId = currentPieceEntry ? currentPieceEntry.contractId : null;
  updateNavActive('#/');
  renderCatalog();
  if (hash === '#catalog' || hash === '#/catalog') {
    lastCatalogScrollY = null;
    lastInspectedContractId = null;
    setTimeout(() => {
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  } else if (returnedFromPieceId || lastInspectedContractId) {
    const targetId = returnedFromPieceId || lastInspectedContractId;
    const savedY = lastCatalogScrollY;
    lastCatalogScrollY = null;
    lastInspectedContractId = null;
    requestAnimationFrame(() => {
      const targetCard = targetId
        ? document.querySelector(`.catalog-card[data-contract-id="${CSS.escape(targetId)}"]`)
        : null;
      if (savedY !== null && targetCard) {
        window.scrollTo({ top: savedY, behavior: 'instant' });
        const rect = targetCard.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) {
          targetCard.scrollIntoView({ behavior: 'instant', block: 'center' });
        }
      } else if (targetCard) {
        targetCard.scrollIntoView({ behavior: 'instant', block: 'center' });
      } else if (savedY !== null) {
        window.scrollTo({ top: savedY, behavior: 'instant' });
      }
      if (targetCard) {
        targetCard.classList.add('card-returned');
        setTimeout(() => targetCard.classList.remove('card-returned'), 1400);
      }
    });
  }
}

function renderSwapView() {
  currentPieceEntry = null;
  lastCatalogScrollY = null;
  lastInspectedContractId = null;
  document.getElementById('view-catalog').style.display = 'none';
  document.getElementById('view-page').style.display = 'none';
  document.getElementById('view-piece').style.display = 'none';
  const swapView = document.getElementById('view-swap');
  if (swapView) swapView.style.display = '';
  window.scrollTo({ top: 0, behavior: 'instant' });
  window.onMintinSwapRouteEnter?.();
}

function renderPage(sectionId) {
  currentPieceEntry = null;
  lastCatalogScrollY = null;
  lastInspectedContractId = null;
  document.getElementById('view-catalog').style.display = 'none';
  document.getElementById('view-piece').style.display = 'none';
  const swapView = document.getElementById('view-swap');
  if (swapView) swapView.style.display = 'none';
  const pageView = document.getElementById('view-page');
  pageView.style.display = '';

  pageView.querySelectorAll('section[id]').forEach((sec) => {
    const active = sec.id === sectionId;
    sec.style.display = active ? '' : 'none';
    if (active) {
      sec.classList.add('reveal-visible');
      sec.querySelectorAll('.reveal').forEach((el) => el.classList.add('reveal-visible'));
    }
  });

  if (sectionId === 'contracts' && SITE_DATA?.entries) {
    const visible = SITE_DATA.entries.filter((e) => isEntryVisible(e));
    const byNetwork = selectedNetwork === 'all'
      ? visible
      : visible.filter((e) => String(e.chainId) === selectedNetwork);
    renderContractsTable(byNetwork);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function getNetworkThemeClass(chainId) {
  if (chainId === 57073) return 'net-ink';
  if (chainId === 8453) return 'net-base';
  if (chainId === 4663) return 'net-robinhood';
  return 'net-default';
}

let hiddenSectionOpen = false;

function createCatalogCard(entry, cardIdx, state) {
  const idx = SITE_DATA.entries.indexOf(entry);
  const isMinted = state === 'minted';
  const isClosed = state === 'closed';
  const remMs = getRemainingMs(entry);
  const archiveMs = getArchiveRemainingMs(entry);

  let badgeAttr = `data-window-id="${entry.contractId}"`;
  let badgeClass = 'window-pill';
  let badgeText = formatRemaining(remMs);
  let btnText = 'Mint';
  let btnDisabled = false;

  if (isMinted) {
    badgeAttr = `data-archive-id="${entry.contractId}"`;
    badgeClass = 'window-pill ended';
    badgeText = 'Minted';
    btnText = 'Minted';
    btnDisabled = true;
  } else if (isClosed) {
    badgeAttr = `data-archive-id="${entry.contractId}"`;
    badgeClass = 'window-pill ended';
    badgeText = formatClosedRemaining(archiveMs);
    btnText = 'Closed';
    btnDisabled = true;
  }

  const card = document.createElement('article');
  card.className = `catalog-card${isClosed ? ' is-ended' : ''}${isMinted ? ' is-minted' : ''}`;
  card.dataset.contractId = entry.contractId;
  card.tabIndex = 0;
  card.setAttribute('role', 'link');
  card.setAttribute('aria-label', `${entry.title} — inspect details`);
  card.style.setProperty('--stagger', String(cardIdx));
  card.innerHTML = `
    <div class="card-top">
      <span class="lot-number">Lot ${String(idx + 1).padStart(3, '0')}</span>
      <div class="card-top-meta">
        <span class="${badgeClass}" ${badgeAttr}>${badgeText}</span>
        <span class="symbol-badge">${entry.symbol}</span>
      </div>
    </div>
    ${entry.imageFile ? `<img src="assets/${entry.imageFile}" alt="${entry.title}" loading="lazy" />` : ''}
    <span class="card-title">${entry.title}</span>
    <span class="card-desc">${entry.description || `Verified on-chain collectible on ${entry.networkName}.`}</span>
    <div class="card-footer">
      <button type="button" class="card-net-btn ${getNetworkThemeClass(entry.chainId)}" title="Filter by ${entry.networkName}">
        <span class="net-dot" aria-hidden="true"></span>
        <span>${entry.networkName}</span>
      </button>
      <button type="button" class="card-mint-btn" ${btnDisabled ? 'disabled' : ''}>${btnText}</button>
    </div>
  `;

  card.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) return;
    location.hash = `#/piece/${entry.contractId}`;
  });
  card.addEventListener('keydown', (e) => {
    if (e.target !== card) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      location.hash = `#/piece/${entry.contractId}`;
    }
  });

  card.querySelector('.card-net-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    const next = selectedNetwork === String(entry.chainId) ? 'all' : String(entry.chainId);
    setSelectedNetwork(next);
  });

  const mintBtn = card.querySelector('.card-mint-btn');
  if (!btnDisabled) {
    mintBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      mintFromCard(entry, mintBtn);
    });
  }

  return card;
}

function renderCardList(gridEl, entries, state) {
  if (!gridEl) return;
  gridEl.innerHTML = '';
  entries.forEach((entry, cardIdx) => {
    gridEl.appendChild(createCatalogCard(entry, cardIdx, state));
  });
}

function renderContractsTable(entries) {
  const tbody = document.getElementById('contracts-tbody');
  if (!tbody) return;
  const rows = entries || SITE_DATA.entries;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--cream-dim);padding:24px;">No contracts listed for this network yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map((entry) => {
    const idx = SITE_DATA.entries.indexOf(entry);
    return `
      <tr>
        <td><code>Lot ${String(idx + 1).padStart(3, '0')}</code></td>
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
    `;
  }).join('');
}

function renderCatalog() {
  currentPieceEntry = null;
  document.getElementById('view-catalog').style.display = '';
  document.getElementById('view-page').style.display = 'none';
  document.getElementById('view-piece').style.display = 'none';
  const swapView = document.getElementById('view-swap');
  if (swapView) swapView.style.display = 'none';

  const now = Date.now();
  const visibleAll = SITE_DATA.entries.filter((e) => isEntryVisible(e, now));
  const byNetwork = selectedNetwork === 'all'
    ? visibleAll
    : visibleAll.filter((e) => String(e.chainId) === selectedNetwork);

  const query = (document.getElementById('catalog-search')?.value || '').trim().toLowerCase();
  const filtered = query
    ? byNetwork.filter((e) =>
        e.title.toLowerCase().includes(query) ||
        e.symbol.toLowerCase().includes(query) ||
        (e.description || '').toLowerCase().includes(query)
      )
    : byNetwork;

  const activeEntries = [];
  const closedEntries = [];
  const hiddenEntries = [];

  filtered.forEach((e) => {
    if (isMintedHidden(e)) {
      hiddenEntries.push(e);
    } else if (getEntryPhase(e, now) === 'closed') {
      closedEntries.push(e);
    } else {
      activeEntries.push(e);
    }
  });

  const metricCount = document.getElementById('metric-count');
  if (metricCount) metricCount.textContent = String(byNetwork.filter((e) => !isMintedHidden(e)).length);

  const activeGrid = document.getElementById('catalog-grid');
  const emptyNote = document.getElementById('catalog-empty');
  const endedDivider = document.getElementById('catalog-ended-divider');
  const endedGrid = document.getElementById('catalog-ended-grid');
  const hiddenSection = document.getElementById('catalog-hidden-section');
  const hiddenCount = document.getElementById('hidden-count');
  const hiddenGrid = document.getElementById('catalog-hidden-grid');
  const hiddenToggle = document.getElementById('hidden-toggle-btn');

  renderCardList(activeGrid, activeEntries, 'active');

  if (emptyNote) {
    const netObj = getAvailableNetworks().find((n) => n.key === selectedNetwork);
    const showEmpty = activeEntries.length === 0 && closedEntries.length === 0;
    emptyNote.style.display = showEmpty ? '' : 'none';
    if (showEmpty) {
      if (byNetwork.length === 0 && netObj) {
        emptyNote.textContent = `No collections deployed on ${netObj.fullName} yet`;
      } else if (hiddenEntries.length > 0 && !query) {
        emptyNote.textContent = 'All live collections have been minted — check Hidden below';
      } else {
        emptyNote.textContent = 'No collections match your search';
      }
    }
  }

  if (endedDivider && endedGrid) {
    const hasClosed = closedEntries.length > 0;
    endedDivider.style.display = hasClosed ? '' : 'none';
    endedGrid.style.display = hasClosed ? '' : 'none';
    if (hasClosed) renderCardList(endedGrid, closedEntries, 'closed');
    else endedGrid.innerHTML = '';
  }

  if (hiddenSection && hiddenGrid && hiddenCount && hiddenToggle) {
    const hasHidden = hiddenEntries.length > 0;
    hiddenSection.style.display = hasHidden ? '' : 'none';
    hiddenCount.textContent = String(hiddenEntries.length);
    hiddenToggle.setAttribute('aria-expanded', String(hiddenSectionOpen));
    hiddenGrid.style.display = hasHidden && hiddenSectionOpen ? '' : 'none';
    if (hasHidden) renderCardList(hiddenGrid, hiddenEntries, 'minted');
    else hiddenGrid.innerHTML = '';
  }

  renderContractsTable(byNetwork);
}

function renderPiece(contractId) {
  const entry = SITE_DATA.entries.find((e) => e.contractId === contractId);
  if (!entry || !isEntryVisible(entry)) {
    location.hash = '#/';
    return;
  }
  currentPieceEntry = entry;
  document.getElementById('view-catalog').style.display = 'none';
  document.getElementById('view-page').style.display = 'none';
  document.getElementById('view-piece').style.display = '';
  const swapView = document.getElementById('view-swap');
  if (swapView) swapView.style.display = 'none';
  window.scrollTo({ top: 0, behavior: 'instant' });

  const index = SITE_DATA.entries.indexOf(entry);
  document.getElementById('piece-lot').textContent = `Lot ${String(index + 1).padStart(3, '0')}`;
  document.getElementById('piece-title').textContent = entry.title;
  document.getElementById('piece-meta').textContent =
    `${entry.kind === 'nft' ? 'Collectible' : 'Token'} · ${entry.networkName} · ${entry.symbol}`;
  const verifiedTag = document.getElementById('piece-verified-tag');
  if (verifiedTag) verifiedTag.textContent = entry.networkName;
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
      ? `Already minted — <a href="${entry.explorerUrl}/tx/${mintedRec.txHash}" target="_blank" rel="noopener">view transaction on ${entry.networkName} Explorer ↗</a>`
      : 'Already minted in this browser during the 48-hour window';
  } else if (isWindowExpired(entry)) {
    statusEl.className = 'mint-status error';
    statusEl.textContent = 'The 24-hour minting window for this collection has ended';
  } else {
    statusEl.textContent = '';
    statusEl.className = 'mint-status';
  }

  updateConnectButtons();
  document.getElementById('mint-action-btn').onclick = () => mint(entry);
}

setInterval(() => {
  if (!SITE_DATA) return;
  const now = Date.now();

  if (currentPieceEntry) {
    if (!isEntryVisible(currentPieceEntry, now)) {
      location.hash = '#/';
      return;
    }
    const pieceWindowEl = document.getElementById('piece-window');
    if (pieceWindowEl) {
      pieceWindowEl.textContent = isWindowExpired(currentPieceEntry)
        ? formatClosedRemaining(getArchiveRemainingMs(currentPieceEntry))
        : formatRemaining(getRemainingMs(currentPieceEntry));
    }
    syncMintButtonState(currentPieceEntry);
    return;
  }

  const catalogView = document.getElementById('view-catalog');
  if (!catalogView || catalogView.style.display === 'none') return;

  let needsRerender = false;
  document.querySelectorAll('[data-window-id]').forEach((el) => {
    const entry = SITE_DATA.entries.find((e) => e.contractId === el.dataset.windowId);
    if (!entry) return;
    if (getEntryPhase(entry, now) !== 'active') {
      needsRerender = true;
      return;
    }
    el.textContent = formatRemaining(getRemainingMs(entry));
  });

  document.querySelectorAll('[data-archive-id]').forEach((el) => {
    const entry = SITE_DATA.entries.find((e) => e.contractId === el.dataset.archiveId);
    if (!entry) return;
    if (!isEntryVisible(entry, now)) {
      needsRerender = true;
      return;
    }
    if (!isMintedHidden(entry)) {
      el.textContent = formatClosedRemaining(getArchiveRemainingMs(entry));
    }
  });

  // Also check if a new daily batch just reached its mintStart
  if (!needsRerender) {
    const renderedIds = new Set(
      Array.from(document.querySelectorAll('.catalog-card')).map((c) => c.dataset.contractId)
    );
    for (const entry of SITE_DATA.entries) {
      if (getEntryPhase(entry, now) === 'active' && !isMintedHidden(entry) && !renderedIds.has(entry.contractId)) {
        if (selectedNetwork === 'all' || String(entry.chainId) === selectedNetwork) {
          const q = (document.getElementById('catalog-search')?.value || '').trim().toLowerCase();
          if (!q || entry.title.toLowerCase().includes(q) || entry.symbol.toLowerCase().includes(q)) {
            needsRerender = true;
            break;
          }
        }
      }
    }
  }

  if (needsRerender) renderCatalog();
}, 1000);

// ---------- Hidden Section Toggle, Search, Copy & Smooth Section Navigation ----------
document.getElementById('hidden-toggle-btn')?.addEventListener('click', () => {
  hiddenSectionOpen = !hiddenSectionOpen;
  const btn = document.getElementById('hidden-toggle-btn');
  const grid = document.getElementById('catalog-hidden-grid');
  if (btn) btn.setAttribute('aria-expanded', String(hiddenSectionOpen));
  if (grid) grid.style.display = hiddenSectionOpen ? '' : 'none';
});
document.getElementById('catalog-search')?.addEventListener('input', () => {
  const hash = location.hash || '#/';
  if (!hash.startsWith('#/piece/') && !SECTION_ROUTES[hash]) renderCatalog();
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

function isNewYearSeason(now = new Date()) {
  const params = new URLSearchParams(location.search);
  const override = params.get('snow');
  if (override === '1') return true;
  if (override === '0') return false;
  const month = now.getMonth(); // 0 = Jan, 11 = Dec
  const day = now.getDate();
  return (month === 11 && day >= 15) || (month === 0 && day <= 7);
}

function initSeasonalSnow() {
  if (!isNewYearSeason()) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (document.getElementById('seasonal-snow')) return;

  const canvas = document.createElement('canvas');
  canvas.id = 'seasonal-snow';
  canvas.className = 'seasonal-snow';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = null;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize, { passive: true });

  const count = width < 640 ? 32 : 58;
  const flakes = Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 1.2 + Math.random() * 2.2,
    speedY: 0.45 + Math.random() * 0.85,
    drift: (Math.random() - 0.5) * 0.35,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.25 + Math.random() * 0.5
  }));

  const tick = () => {
    if (document.hidden) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    ctx.clearRect(0, 0, width, height);
    for (const f of flakes) {
      f.phase += 0.015;
      f.y += f.speedY;
      f.x += f.drift + Math.sin(f.phase) * 0.25;
      if (f.y > height + 6) {
        f.y = -6;
        f.x = Math.random() * width;
      }
      if (f.x > width + 6) f.x = -6;
      else if (f.x < -6) f.x = width + 6;

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(244, 240, 232, ${f.alpha})`;
      ctx.fill();
    }
    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !rafId) rafId = requestAnimationFrame(tick);
  });
}

initSeasonalSnow();
restoreWalletConnection();

loadData().then(() => {
  render();
  initScrollReveal();
});
