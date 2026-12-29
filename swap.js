// Mintin — Multi-Chain Swap, Metric Multi-Network Stock Auto-Loop & Ink Stock Auto-Loop

(function () {
  const NATIVE_KYBER = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';
  const NATIVE_LIFI = '0x0000000000000000000000000000000000000000';
  const METRIC_ROUTER = '0x02201E6f13c41506c7Bb635d7543F98826229aB7';
  const METRIC_EXACT_INPUT_SINGLE_SELECTOR = '0x865f5093';
  const SAVED_LOOPS_KEY = 'mintin.savedLoops.v1';

  function loadSavedLoopsMap() {
    try {
      const raw = localStorage.getItem(SAVED_LOOPS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveHealthyLoop(scopeKey, startTok, stocks) {
    if (!stocks || !stocks.length) return;
    try {
      const all = loadSavedLoopsMap();
      all[scopeKey] = {
        startAddr: startTok?.address || '',
        startSymbol: startTok?.symbol || '',
        stocks: stocks.map((s) => ({
          address: s.address,
          symbol: s.symbol,
          name: s.name || s.symbol,
          decimals: Number(s.decimals ?? 18)
        })),
        updatedAt: Date.now()
      };
      localStorage.setItem(SAVED_LOOPS_KEY, JSON.stringify(all));
    } catch {}
  }

  function getSavedLoop(scopeKey) {
    const all = loadSavedLoopsMap();
    const item = all[scopeKey];
    return item && Array.isArray(item.stocks) && item.stocks.length ? item : null;
  }

  function deleteSavedLoop(scopeKey) {
    try {
      const all = loadSavedLoopsMap();
      delete all[scopeKey];
      localStorage.setItem(SAVED_LOOPS_KEY, JSON.stringify(all));
    } catch {}
  }

  function renderSavedLoopSelector(kind) {
    const isInk = kind === 'ink';
    const scopeKey = isInk ? 'ink:57073' : `metric:${metricLoop.chainId}`;
    const row = document.getElementById(isInk ? 'inkSavedRow' : 'metricSavedRow');
    const sel = document.getElementById(isInk ? 'inkSavedSelect' : 'metricSavedSelect');
    if (!row || !sel) return;

    const saved = getSavedLoop(scopeKey);
    const prevVal = sel.value;
    if (!saved) {
      row.style.display = 'none';
      sel.innerHTML = `<option value="auto">${isInk ? 'Auto (All Ink xStocks)' : 'Auto (Discover pools)'}</option>`;
      sel.value = 'auto';
      return;
    }

    const preview = saved.stocks.map((s) => s.symbol).slice(0, 4).join(', ') + (saved.stocks.length > 4 ? ` +${saved.stocks.length - 4}` : '');
    sel.innerHTML = `
      <option value="auto">${isInk ? 'Auto (All Ink xStocks)' : 'Auto (Discover pools)'}</option>
      <option value="saved">Saved (${saved.stocks.length}: ${preview})</option>
    `;
    sel.value = prevVal === 'saved' ? 'saved' : 'auto';
    row.style.display = 'flex';
  }

  const SWAP_CHAINS = {
    8453: {
      chainId: 8453,
      name: 'Base Mainnet',
      shortName: 'Base',
      currencySymbol: 'ETH',
      rpcs: ['https://mainnet.base.org', 'https://base-rpc.publicnode.com'],
      explorer: 'https://basescan.org',
      kyberSlug: 'base',
      weth: '0x4200000000000000000000000000000000000006',
      hubSymbol: 'USDC',
      hubAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      aggregators: { metric: true, velora: true, sushi: true, kyber: true, lifi: true },
      tokens: [
        { symbol: 'ETH', name: 'Ether', address: NATIVE_KYBER, decimals: 18, native: true },
        { symbol: 'USDC', name: 'USD Coin', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
        { symbol: 'WETH', name: 'Wrapped Ether', address: '0x4200000000000000000000000000000000000006', decimals: 18 },
        { symbol: 'cbBTC', name: 'Coinbase Wrapped BTC', address: '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf', decimals: 8 },
        { symbol: 'NVDAC', name: 'NVIDIA (Base Stock)', address: '0xb20000000000000000000078ee7ce2fE4908108C', decimals: 18 },
        { symbol: 'AAPLC', name: 'Apple (Base Stock)', address: '0xb200000000000000000000C2e324d24d7eEcd1fb', decimals: 18 },
        { symbol: 'GOOGLC', name: 'Alphabet (Base Stock)', address: '0xb2000000000000000000002D0BA3164cc74f58B7', decimals: 18 },
        { symbol: 'METAC', name: 'Meta (Base Stock)', address: '0xb2000000000000000000008bC8786B856E61707C', decimals: 18 },
        { symbol: 'AMZNC', name: 'Amazon (Base Stock)', address: '0xb200000000000000000000d9192b6B456483C2E8', decimals: 18 },
        { symbol: 'ANTC', name: 'Anthropic (Base Stock)', address: '0xb20000000000000000000016e38FD364d271Ba28', decimals: 18 },
        { symbol: 'SPCXC', name: 'SpaceX (Base Stock)', address: '0xb2000000000000000000007b9fcbd005511aCBd5', decimals: 18 },
        { symbol: 'AERO', name: 'Aerodrome', address: '0x940181a94A35A4569E4529A3CDfB74e38FD98631', decimals: 18 }
      ]
    },
    57073: {
      chainId: 57073,
      name: 'Ink Mainnet',
      shortName: 'Ink',
      currencySymbol: 'ETH',
      rpcs: ['https://rpc-gel.inkonchain.com', 'https://rpc-qnd.inkonchain.com'],
      explorer: 'https://explorer.inkonchain.com',
      kyberSlug: 'ink',
      weth: '0x4200000000000000000000000000000000000006',
      hubSymbol: 'USDC',
      hubAddress: '0x2D270e6886d130D724215A266106e6832161EAEd',
      aggregators: { metric: false, velora: false, sushi: false, kyber: true, lifi: true },
      tokens: [
        { symbol: 'ETH', name: 'Ether', address: NATIVE_KYBER, decimals: 18, native: true },
        { symbol: 'USDC', name: 'USD Coin', address: '0x2D270e6886d130D724215A266106e6832161EAEd', decimals: 6 },
        { symbol: 'USDC.e', name: 'Bridged USDC', address: '0xF1815bd50389c46847f0Bda824eC8da914045D14', decimals: 6 },
        { symbol: 'WETH', name: 'Wrapped Ether', address: '0x4200000000000000000000000000000000000006', decimals: 18 },
        { symbol: 'NVDAx', name: 'NVIDIA xStock', address: '0xc845b2894dBddd03858fd2D643B4eF725fE0849d', decimals: 18 },
        { symbol: 'AAPLx', name: 'Apple xStock', address: '0x9d275685dC284C8eB1C79f6ABA7a63Dc75ec890a', decimals: 18 },
        { symbol: 'TSLAx', name: 'Tesla xStock', address: '0x8aD3c73F833d3F9A523aB01476625F269aEB7Cf0', decimals: 18 },
        { symbol: 'SPYx', name: 'SP500 xStock', address: '0x90A2a4c76b5D8c0bc892A69EA28Aa775a8f2dD48', decimals: 18 },
        { symbol: 'QQQx', name: 'Nasdaq xStock', address: '0xa753A7395cAe905Cd615Da0B82A53E0560f250af', decimals: 18 },
        { symbol: 'GOOGLx', name: 'Alphabet xStock', address: '0xe92f673Ca36C5E2Efd2DE7628f815f84807e803F', decimals: 18 },
        { symbol: 'METAx', name: 'Meta xStock', address: '0x96702be57Cd9777f835117a809C7124fe4ec989A', decimals: 18 },
        { symbol: 'AMZNx', name: 'Amazon.com xStock', address: '0x3557Ba345B01EFa20A1bdDC61F573BFD87195081', decimals: 18 },
        { symbol: 'MSFTx', name: 'Microsoft xStock', address: '0x5621737f42dAE558b81269FcB9E9E70c19Aa6b35', decimals: 18 },
        { symbol: 'COINx', name: 'Coinbase xStock', address: '0x364f210f430eC2448Fc68A49203040F6124096F0', decimals: 18 },
        { symbol: 'HOODx', name: 'Robinhood xStock', address: '0xE1385FDd5ffB10081Cd52C56584F25EFa9084015', decimals: 18 },
        { symbol: 'MSTRx', name: 'MicroStrategy xStock', address: '0xAE2f842EF90C0d5213259Ab82639D5BBF649b08E', decimals: 18 },
        { symbol: 'ANTx', name: 'Anthropic xStock', address: '0x909369940f22dC1c143aC78753A33f41597138B1', decimals: 18 },
        { symbol: 'SPCXx', name: 'SpaceX xStock', address: '0x68fa48B1C2FE52b3D776E1953e0E782b5044Ce28', decimals: 18 }
      ]
    },
    1: {
      chainId: 1,
      name: 'Ethereum Mainnet',
      shortName: 'Ethereum',
      currencySymbol: 'ETH',
      rpcs: ['https://ethereum-rpc.publicnode.com', 'https://cloudflare-eth.com'],
      explorer: 'https://etherscan.io',
      kyberSlug: 'ethereum',
      weth: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      hubSymbol: 'USDC',
      hubAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      aggregators: { metric: true, velora: true, sushi: true, kyber: true, lifi: true },
      tokens: [
        { symbol: 'ETH', name: 'Ether', address: NATIVE_KYBER, decimals: 18, native: true },
        { symbol: 'USDC', name: 'USD Coin', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
        { symbol: 'USDT', name: 'Tether USD', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
        { symbol: 'WETH', name: 'Wrapped Ether', address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', decimals: 18 }
      ]
    },
    56: {
      chainId: 56,
      name: 'BNB Smart Chain',
      shortName: 'BNB Chain',
      currencySymbol: 'BNB',
      rpcs: ['https://bsc-dataseed.binance.org', 'https://bsc-rpc.publicnode.com'],
      explorer: 'https://bscscan.com',
      kyberSlug: 'bsc',
      weth: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
      hubSymbol: 'USDT',
      hubAddress: '0x55d398326f99059fF775485246999027B3197955',
      aggregators: { metric: true, velora: true, sushi: true, kyber: true, lifi: true },
      tokens: [
        { symbol: 'BNB', name: 'BNB', address: NATIVE_KYBER, decimals: 18, native: true },
        { symbol: 'USDT', name: 'Tether USD', address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18 },
        { symbol: 'USDC', name: 'USD Coin', address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', decimals: 18 },
        { symbol: 'WBNB', name: 'Wrapped BNB', address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18 }
      ]
    },
    4663: {
      chainId: 4663,
      name: 'Robinhood Chain',
      shortName: 'Robinhood',
      currencySymbol: 'ETH',
      rpcs: ['https://rpc.mainnet.chain.robinhood.com'],
      explorer: 'https://robinhoodchain.blockscout.com',
      kyberSlug: null,
      weth: '0x4200000000000000000000000000000000000006',
      hubSymbol: 'USDG',
      hubAddress: '',
      aggregators: { metric: true, velora: false, sushi: false, kyber: false, lifi: false },
      tokens: [
        { symbol: 'ETH', name: 'Ether', address: NATIVE_KYBER, decimals: 18, native: true }
      ]
    }
  };

  // Non-stock crypto/stable symbols excluded when Metric Auto-Loop is in Stock Markets mode
  const NON_STOCK_SYMBOLS = new Set([
    'ETH', 'WETH', 'BNB', 'WBNB', 'BTC', 'WBTC', 'CBBTC', 'BTCB',
    'USDC', 'USDT', 'USDC.E', 'USDBC', 'DAI', 'EURC', 'FRXUSD', 'USDG', 'USDE', 'SUSDE',
    'WSTETH', 'WEETH', 'RSETH', 'EZETH', 'SFRXETH', 'SYRUPUSDC', 'SYRUPUSDT',
    'AAVE', 'UNI', 'LINK', 'ENA', 'QNT', 'ZRO', 'MORPHO', 'ONDO', 'PAXG', 'XAUT',
    'LIT', 'WPEARL', 'VVV', 'TAO', 'POD', 'SURPLUS', 'NOICE', 'ANTS', 'CRV',
    'BNKR', 'ICNT', 'CAKE', 'DEGEN', 'AERO', 'SOL', 'BNCB', 'STRN', 'PONS'
  ]);

  const INK_CURATED_STOCKS = [
    // Deepest verified liquidity pools on Ink first
    { symbol: 'AAPLx', name: 'Apple xStock', address: '0x9d275685dC284C8eB1C79f6ABA7a63Dc75ec890a', decimals: 18 },
    { symbol: 'TSLAx', name: 'Tesla xStock', address: '0x8aD3c73F833d3F9A523aB01476625F269aEB7Cf0', decimals: 18 },
    { symbol: 'SPCXx', name: 'SpaceX xStock', address: '0x68fa48B1C2FE52b3D776E1953e0E782b5044Ce28', decimals: 18 },
    { symbol: 'SPYx', name: 'SP500 xStock', address: '0x90A2a4c76b5D8c0bc892A69EA28Aa775a8f2dD48', decimals: 18 },
    { symbol: 'QQQx', name: 'Nasdaq xStock', address: '0xa753A7395cAe905Cd615Da0B82A53E0560f250af', decimals: 18 },
    { symbol: 'NVDAx', name: 'NVIDIA xStock', address: '0xc845b2894dBddd03858fd2D643B4eF725fE0849d', decimals: 18 },
    { symbol: 'MSTRx', name: 'MicroStrategy xStock', address: '0xAE2f842EF90C0d5213259Ab82639D5BBF649b08E', decimals: 18 },
    { symbol: 'ANTx', name: 'Anthropic xStock', address: '0x909369940f22dC1c143aC78753A33f41597138B1', decimals: 18 },
    { symbol: 'METAx', name: 'Meta xStock', address: '0x96702be57Cd9777f835117a809C7124fe4ec989A', decimals: 18 },
    { symbol: 'AMZNx', name: 'Amazon.com xStock', address: '0x3557Ba345B01EFa20A1bdDC61F573BFD87195081', decimals: 18 },
    { symbol: 'MSFTx', name: 'Microsoft xStock', address: '0x5621737f42dAE558b81269FcB9E9E70c19Aa6b35', decimals: 18 },
    { symbol: 'HOODx', name: 'Robinhood xStock', address: '0xE1385FDd5ffB10081Cd52C56584F25EFa9084015', decimals: 18 },
    { symbol: 'GOOGLx', name: 'Alphabet xStock', address: '0xe92f673Ca36C5E2Efd2DE7628f815f84807e803F', decimals: 18 },
    { symbol: 'COINx', name: 'Coinbase xStock', address: '0x364f210f430eC2448Fc68A49203040F6124096F0', decimals: 18 },
    { symbol: 'AVGOx', name: 'Broadcom xStock', address: '0x38BAC69cbBd28156796e4163B2B6dcb81E336565', decimals: 18 },
    { symbol: 'GLDx', name: 'Gold xStock', address: '0x2380F2673C640fB67E2d6B55B44C62F0E0e69DA9', decimals: 18 },
    { symbol: 'MUx', name: 'Micron xStock', address: '0xf6a873BAe4Ba1B304e45dF52A4b7D176E1C6a8c4', decimals: 18 },
    { symbol: 'INTCx', name: 'Intel xStock', address: '0xf8A80D1cb9cFD70D03D655D9dF42339846F3B3C8', decimals: 18 },
    { symbol: 'AMDx', name: 'AMD xStock', address: '0x3522513E5F146a2006e2901b05f16B2821485E19', decimals: 18 }
  ];

  // ---------- Helpers ----------
  const getAcc = () => window.mintinWallet?.getAccount?.() || '';
  const getProv = () => window.mintinWallet?.getProvider?.() || null;

  function pad32(hex) {
    return String(hex || '').replace(/^0x/i, '').toLowerCase().padStart(64, '0');
  }

  function parseUnits(val, decimals) {
    const clean = String(val || '').trim().replace(/,/g, '');
    if (!clean || !/^\d*\.?\d*$/.test(clean) || clean === '.') return 0n;
    const [w = '0', f = ''] = clean.split('.');
    const frac = (f + '0'.repeat(decimals)).slice(0, decimals);
    return BigInt(w || '0') * (10n ** BigInt(decimals)) + BigInt(frac || '0');
  }

  function formatUnits(raw, decimals, maxFrac = 6) {
    const b = BigInt(raw || 0);
    const neg = b < 0n ? '-' : '';
    const abs = b < 0n ? -b : b;
    const base = 10n ** BigInt(decimals);
    const whole = abs / base;
    const frac = (abs % base).toString().padStart(decimals, '0').slice(0, maxFrac).replace(/0+$/, '');
    return neg + whole.toString() + (frac ? '.' + frac : '');
  }

  async function rpcCall(chainId, method, params) {
    const cfg = SWAP_CHAINS[chainId];
    const rpcs = cfg?.rpcs || [];
    for (const url of rpcs) {
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
        });
        if (!r.ok) continue;
        const d = await r.json();
        if (d && d.result !== undefined) return d.result;
      } catch {}
    }
    const eth = getProv();
    if (eth) return eth.request({ method, params });
    throw new Error('RPC unavailable');
  }

  async function fetchTokenBalance(chainId, token) {
    const acc = getAcc();
    if (!acc || !token?.address) return 0n;
    const method = token.native ? 'eth_getBalance' : 'eth_call';
    const params = token.native
      ? [acc, 'latest']
      : [{ to: token.address, data: '0x70a08231' + pad32(acc) }, 'latest'];
    try {
      const res = await rpcCall(chainId, method, params);
      return res && res !== '0x' ? BigInt(res) : 0n;
    } catch {
      return 0n;
    }
  }

  async function ensureWalletChain(eth, chainId) {
    const cfg = SWAP_CHAINS[chainId];
    const currentHex = await eth.request({ method: 'eth_chainId' });
    const desiredHex = '0x' + Number(chainId).toString(16);
    if (currentHex.toLowerCase() === desiredHex.toLowerCase()) return;
    try {
      await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: desiredHex }] });
    } catch (err) {
      if (err && err.code === 4902 && cfg) {
        await eth.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: desiredHex,
            chainName: cfg.name,
            rpcUrls: cfg.rpcs,
            nativeCurrency: { name: cfg.currencySymbol, symbol: cfg.currencySymbol, decimals: 18 },
            blockExplorerUrls: [cfg.explorer]
          }]
        });
      } else {
        throw err;
      }
    }
  }

  async function waitForTxConfirmed(eth, txHash) {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const rc = await eth.request({ method: 'eth_getTransactionReceipt', params: [txHash] });
        if (rc && rc.status === '0x1') return true;
        if (rc && rc.status === '0x0') throw new Error('Transaction reverted on-chain');
      } catch (e) {
        if (e.message === 'Transaction reverted on-chain') throw e;
      }
    }
    return true;
  }

  async function ensureAllowance(eth, chainId, token, spender, neededRaw, setStatusFn) {
    if (token.native || !spender) return;
    const acc = getAcc();
    const data = '0xdd62ed3e' + pad32(acc) + pad32(spender);
    const res = await eth.request({ method: 'eth_call', params: [{ to: token.address, data }, 'latest'] });
    const current = res && res !== '0x' ? BigInt(res) : 0n;
    if (current >= neededRaw) return;
    if (setStatusFn) setStatusFn(`Approving ${token.symbol} in wallet...`);
    const approveData = '0x095ea7b3' + pad32(spender) + neededRaw.toString(16).padStart(64, '0');
    const appTx = await eth.request({
      method: 'eth_sendTransaction',
      params: [{ from: acc, to: token.address, data: approveData, chainId: '0x' + chainId.toString(16) }]
    });
    if (setStatusFn) setStatusFn(`Waiting for ${token.symbol} approval...`);
    await waitForTxConfirmed(eth, appTx);
  }

  function encodeMetricExactInputSingle({ pool, tokenIn, tokenOut, zeroForOne, amountIn, amountOutMinimum, recipient, deadline, priceLimitX64 }) {
    const u = (v) => BigInt(v).toString(16).padStart(64, '0');
    const a = (addr) => pad32(addr);
    return METRIC_EXACT_INPUT_SINGLE_SELECTOR
      + u(32)
      + a(pool)
      + a(tokenIn)
      + a(tokenOut)
      + u(zeroForOne ? 1 : 0)
      + u(amountIn)
      + u(amountOutMinimum)
      + a(recipient)
      + u(deadline)
      + u(priceLimitX64)
      + u(320)
      + u(0);
  }

  function isStockSymbol(sym) {
    const s = String(sym || '').trim().toUpperCase();
    if (!s || NON_STOCK_SYMBOLS.has(s)) return false;
    return true;
  }

  // ---------- Manual Swap State ----------
  const swapState = {
    initialized: false,
    chainId: 8453,
    subMode: 'manual', // 'manual' | 'metric-loop' | 'ink-loop'
    providerMode: 'best',
    slippageBps: 50,
    tokenIn: SWAP_CHAINS[8453].tokens[0],
    tokenOut: SWAP_CHAINS[8453].tokens[1],
    balInRaw: 0n,
    balOutRaw: 0n,
    quotes: { metric: null, velora: null, sushi: null, kyber: null, lifi: null },
    selectedAgg: null,
    quoteTimer: null,
    quoteSeq: 0,
    busy: false,
    tokensByChain: new Map(), // chainId -> token[]
    pickerSide: 'in',
    pickerBalances: new Map(),
    pickerBalKey: ''
  };

  function swapSetStatus(html, cls = '') {
    const el = document.getElementById('swapStatus');
    if (!el) return;
    el.className = 'swap-status' + (cls ? ' ' + cls : '');
    el.innerHTML = html;
  }

  function tokIconHtml(t, imgCls = 'swap-tok-img', fbCls = 'swap-tok-fallback') {
    const letter = (t?.symbol || '?').slice(0, 2).toUpperCase();
    if (t?.logoURI) {
      return `<img class="${imgCls}" src="${t.logoURI}" alt="" loading="lazy" onerror="this.outerHTML='<span class=&quot;${fbCls}&quot;>${letter}</span>'" />`;
    }
    return `<span class="${fbCls}">${letter}</span>`;
  }

  function updateSwapTokenButtons() {
    const chev = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="opacity:.7"><path d="m6 9 6 6 6-6"/></svg>`;
    const inBtn = document.getElementById('swapTokenInBtn');
    const outBtn = document.getElementById('swapTokenOutBtn');
    if (inBtn) inBtn.innerHTML = `${tokIconHtml(swapState.tokenIn)}<span>${swapState.tokenIn.symbol}</span>${chev}`;
    if (outBtn) outBtn.innerHTML = `${tokIconHtml(swapState.tokenOut)}<span>${swapState.tokenOut.symbol}</span>${chev}`;
  }

  function getChainTokens(chainId) {
    if (!swapState.tokensByChain.has(chainId)) {
      swapState.tokensByChain.set(chainId, [...(SWAP_CHAINS[chainId]?.tokens || [])]);
    }
    return swapState.tokensByChain.get(chainId);
  }

  async function loadTokensForChain(chainId) {
    const cfg = SWAP_CHAINS[chainId];
    if (!cfg) return;
    const baseList = getChainTokens(chainId);
    const byAddr = new Map();
    baseList.forEach((t) => byAddr.set(t.address.toLowerCase(), { ...t }));

    // Enrich from LI.FI when supported
    if (cfg.aggregators.lifi) {
      try {
        const r = await fetch(`https://li.quest/v1/tokens?chains=${chainId}`);
        if (r.ok) {
          const d = await r.json();
          const list = d?.tokens?.[String(chainId)] || [];
          list.forEach((tok) => {
            const isNative = tok.address === NATIVE_LIFI || tok.address.toLowerCase() === NATIVE_KYBER.toLowerCase();
            const addr = isNative ? NATIVE_KYBER : tok.address;
            const k = addr.toLowerCase();
            const existing = byAddr.get(k);
            if (existing) {
              if (!existing.logoURI && tok.logoURI) existing.logoURI = tok.logoURI;
              if (!existing.name && tok.name) existing.name = tok.name;
              if (tok.priceUSD) existing.priceUSD = tok.priceUSD;
            } else {
              byAddr.set(k, {
                symbol: tok.symbol || 'TKN',
                name: tok.name || tok.symbol || 'Token',
                address: addr,
                decimals: Number(tok.decimals ?? 18),
                logoURI: tok.logoURI || '',
                priceUSD: tok.priceUSD || '',
                native: isNative
              });
            }
          });
        }
      } catch {}
    }

    // Enrich from Metric metadata when supported (especially Robinhood 4663 & stock symbols)
    if (cfg.aggregators.metric) {
      try {
        const r = await fetch(`https://api.metric.xyz/public/v1/evm/${chainId}/metadata`);
        if (r.ok) {
          const d = await r.json();
          const pools = Array.isArray(d?.data) ? d.data : [];
          pools.forEach((p) => {
            [
              { addr: p.token0, sym: p.token0Symbol, dec: p.token0Decimals, price: p.token0FiatPrice },
              { addr: p.token1, sym: p.token1Symbol, dec: p.token1Decimals, price: p.token1FiatPrice }
            ].forEach((item) => {
              if (!item.addr) return;
              const k = item.addr.toLowerCase();
              if (!byAddr.has(k)) {
                byAddr.set(k, {
                  symbol: item.sym || 'TKN',
                  name: item.sym || 'Metric Token',
                  address: item.addr,
                  decimals: Number(item.dec ?? 18),
                  logoURI: '',
                  priceUSD: item.price ? String(item.price) : '',
                  native: false
                });
              }
            });
          });
        }
      } catch {}
    }

    const merged = Array.from(byAddr.values());
    swapState.tokensByChain.set(chainId, merged);
    if (swapState.chainId === chainId) {
      const mIn = byAddr.get(swapState.tokenIn.address.toLowerCase());
      const mOut = byAddr.get(swapState.tokenOut.address.toLowerCase());
      if (mIn) swapState.tokenIn = mIn;
      if (mOut) swapState.tokenOut = mOut;
      if (swapState.tokenOut.address.toLowerCase() === swapState.tokenIn.address.toLowerCase() && merged.length > 1) {
        swapState.tokenOut = merged[1];
      }
      updateSwapTokenButtons();
    }
  }

  function updateProviderButtonsForChain() {
    const cfg = SWAP_CHAINS[swapState.chainId];
    document.querySelectorAll('.prov-btn').forEach((b) => {
      const p = b.dataset.prov;
      const supported = p === 'best' ? true : !!cfg?.aggregators?.[p];
      b.classList.toggle('disabled', !supported);
      b.disabled = !supported;
    });
    if (swapState.providerMode !== 'best' && !cfg?.aggregators?.[swapState.providerMode]) {
      swapState.providerMode = 'best';
      document.querySelectorAll('.prov-btn').forEach((b) => b.classList.toggle('active', b.dataset.prov === 'best'));
    }
  }

  async function onSwapChainChange(newChainId) {
    swapState.chainId = Number(newChainId);
    const list = getChainTokens(swapState.chainId);
    swapState.tokenIn = list[0] || { symbol: 'ETH', address: NATIVE_KYBER, decimals: 18, native: true };
    swapState.tokenOut = list[1] || list[0];
    swapState.quotes = { metric: null, velora: null, sushi: null, kyber: null, lifi: null };
    swapState.selectedAgg = null;
    updateProviderButtonsForChain();
    updateSwapTokenButtons();
    await loadTokensForChain(swapState.chainId);
    if (swapState.chainId === 4663) {
      const updated = getChainTokens(4663);
      if (updated.length > 1 && swapState.tokenOut.address === swapState.tokenIn.address) {
        swapState.tokenOut = updated.find((t) => t.symbol === 'USDG') || updated[1];
        updateSwapTokenButtons();
      }
    }
    refreshSwapBalances();
    scheduleSwapQuote(150);
  }

  function isWrapUnwrapPair() {
    const cfg = SWAP_CHAINS[swapState.chainId];
    const a = swapState.tokenIn;
    const b = swapState.tokenOut;
    if (!cfg || !a || !b) return false;
    const isW = (t) => !t.native && String(t.address || '').toLowerCase() === cfg.weth.toLowerCase();
    return (a.native && isW(b)) || (isW(a) && b.native);
  }

  function effectiveSlippageBps() {
    return isWrapUnwrapPair() ? 0 : swapState.slippageBps;
  }

  async function refreshSwapBalances() {
    const inEl = document.getElementById('swapFromBal');
    const outEl = document.getElementById('swapToBal');
    const acc = getAcc();
    if (!acc) {
      if (inEl) inEl.textContent = 'Bal: —';
      if (outEl) outEl.textContent = 'Bal: —';
      updateSwapCta();
      return;
    }
    try {
      const [bIn, bOut] = await Promise.all([
        fetchTokenBalance(swapState.chainId, swapState.tokenIn),
        fetchTokenBalance(swapState.chainId, swapState.tokenOut)
      ]);
      swapState.balInRaw = bIn;
      swapState.balOutRaw = bOut;
      if (inEl) inEl.textContent = 'Bal: ' + formatUnits(bIn, swapState.tokenIn.decimals, 5);
      if (outEl) outEl.textContent = 'Bal: ' + formatUnits(bOut, swapState.tokenOut.decimals, 5);
    } catch {
      if (inEl) inEl.textContent = 'Bal: —';
      if (outEl) outEl.textContent = 'Bal: —';
    }
    updateSwapCta();
  }

  // ---------- Aggregator Quotes ----------
  async function fetchLifiQuote(chainId, tokenIn, tokenOut, amountRaw, slipBps) {
    const fromTok = tokenIn.native ? NATIVE_LIFI : tokenIn.address;
    const toTok = tokenOut.native ? NATIVE_LIFI : tokenOut.address;
    const fromAddr = getAcc() || '0x000000000000000000000000000000000000dEaD';
    const qs = new URLSearchParams({
      fromChain: String(chainId),
      toChain: String(chainId),
      fromToken: fromTok,
      toToken: toTok,
      fromAmount: amountRaw.toString(),
      fromAddress: fromAddr,
      slippage: (slipBps / 10000).toString(),
      integrator: 'mintin'
    });
    const r = await fetch('https://li.quest/v1/quote?' + qs.toString());
    if (!r.ok) throw new Error('LI.FI HTTP ' + r.status);
    const d = await r.json();
    if (!d?.estimate?.toAmount) throw new Error('No LI.FI route');
    const inUsd = Number(d.estimate.fromAmountUSD || 0);
    const outUsd = Number(d.estimate.toAmountUSD || 0);
    const impactPct = inUsd > 0 && outUsd > 0 ? ((inUsd - outUsd) / inUsd) * 100 : null;
    return {
      agg: 'lifi',
      label: 'LI.FI' + (d.toolDetails?.name ? ' · ' + d.toolDetails.name : ''),
      amountOut: BigInt(d.estimate.toAmount),
      minOut: BigInt(d.estimate.toAmountMin || d.estimate.toAmount),
      spender: d.estimate?.approvalAddress || d.transactionRequest?.to || null,
      txRequest: d.transactionRequest || null,
      inUsd,
      outUsd,
      impactPct
    };
  }

  async function fetchKyberQuote(chainId, tokenIn, tokenOut, amountRaw, slipBps) {
    const slug = SWAP_CHAINS[chainId]?.kyberSlug;
    if (!slug) throw new Error('KyberSwap not supported on this chain');
    const qs = new URLSearchParams({
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      amountIn: amountRaw.toString(),
      slippageTolerance: String(slipBps),
      source: 'mintin'
    });
    const acc = getAcc();
    if (acc) qs.set('to', acc);
    const r = await fetch(`https://aggregator-api.kyberswap.com/${slug}/api/v1/routes?` + qs.toString(), {
      headers: { 'x-client-id': 'mintin' }
    });
    if (!r.ok) throw new Error('Kyber HTTP ' + r.status);
    const d = await r.json();
    const sum = d?.data?.routeSummary;
    if (!sum?.amountOut) throw new Error('No KyberSwap route');
    const out = BigInt(sum.amountOut);
    const minOut = (out * BigInt(10000 - slipBps)) / 10000n;
    const inUsd = Number(sum.amountInUsd || 0);
    const outUsd = Number(sum.amountOutUsd || 0);
    const impactPct = inUsd > 0 && outUsd > 0 ? ((inUsd - outUsd) / inUsd) * 100 : null;
    return {
      agg: 'kyber',
      label: 'KyberSwap',
      amountOut: out,
      minOut,
      spender: sum.routerAddress || d?.data?.routerAddress || null,
      routeSummary: sum,
      kyberSlug: slug,
      inUsd,
      outUsd,
      impactPct
    };
  }

  async function fetchVeloraQuote(chainId, tokenIn, tokenOut, amountRaw, slipBps) {
    const qs = new URLSearchParams({
      srcToken: tokenIn.address,
      destToken: tokenOut.address,
      amount: amountRaw.toString(),
      srcDecimals: String(tokenIn.decimals),
      destDecimals: String(tokenOut.decimals),
      side: 'SELL',
      network: String(chainId),
      version: '6.2'
    });
    const acc = getAcc();
    if (acc) qs.set('userAddress', acc);
    const r = await fetch('https://api.paraswap.io/prices/?' + qs.toString());
    if (!r.ok) throw new Error('Velora HTTP ' + r.status);
    const d = await r.json();
    const pr = d?.priceRoute;
    if (!pr?.destAmount) throw new Error('No Velora route');
    const out = BigInt(pr.destAmount);
    const minOut = (out * BigInt(10000 - slipBps)) / 10000n;
    const dex = pr?.bestRoute?.[0]?.swaps?.[0]?.swapExchanges?.[0]?.exchange || '';
    return {
      agg: 'velora',
      label: 'Velora' + (dex ? ' · ' + dex : ''),
      amountOut: out,
      minOut,
      spender: pr.tokenTransferProxy || null,
      priceRoute: pr
    };
  }

  async function fetchSushiQuote(chainId, tokenIn, tokenOut, amountRaw, slipBps) {
    const qs = new URLSearchParams({
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      amount: amountRaw.toString(),
      maxSlippage: (slipBps / 10000).toString()
    });
    const r = await fetch(`https://api.sushi.com/quote/v7/${chainId}?` + qs.toString());
    if (!r.ok) throw new Error('Sushi HTTP ' + r.status);
    const d = await r.json();
    if (d?.status !== 'Success' || !d?.assumedAmountOut) throw new Error('No Sushi route');
    const out = BigInt(d.assumedAmountOut);
    const minOut = (out * BigInt(10000 - slipBps)) / 10000n;
    return {
      agg: 'sushi',
      label: 'Sushi v7',
      amountOut: out,
      minOut,
      spender: null
    };
  }

  async function fetchMetricQuote(chainId, tokenIn, tokenOut, amountRaw, slipBps) {
    if (tokenIn.native || tokenOut.native) throw new Error('Metric requires ERC-20 pairs');
    const r = await fetch(`https://api.metric.xyz/public/v1/evm/${chainId}/route`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tokenIn: tokenIn.address,
        tokenOut: tokenOut.address,
        amountIn: amountRaw.toString()
      })
    });
    if (!r.ok) throw new Error('Metric HTTP ' + r.status);
    const d = await r.json();
    const route = d?.routes?.[0];
    if (!d?.amountOut || !route || route.routeType !== 'direct' || !route.legs?.length) {
      throw new Error('No direct Metric route');
    }
    const leg = route.legs[0];
    const out = BigInt(d.amountOut);
    const minOut = (out * BigInt(10000 - slipBps)) / 10000n;
    const impactPct = leg.priceImpactE6 !== undefined ? Number(leg.priceImpactE6) / 10000 : null;
    return {
      agg: 'metric',
      label: 'Metric · ' + (leg.pair || 'OMM Pool'),
      amountOut: out,
      minOut,
      spender: METRIC_ROUTER,
      metricLeg: leg,
      impactPct
    };
  }

  function scheduleSwapQuote(delay = 420) {
    clearTimeout(swapState.quoteTimer);
    swapState.quoteTimer = setTimeout(fetchSwapQuotes, delay);
  }

  async function fetchSwapQuotes() {
    const amtStr = document.getElementById('swapAmountIn')?.value || '';
    const amountRaw = parseUnits(amtStr, swapState.tokenIn.decimals);
    const outEl = document.getElementById('swapAmountOut');
    if (amountRaw <= 0n) {
      swapState.quotes = { metric: null, velora: null, sushi: null, kyber: null, lifi: null };
      swapState.selectedAgg = null;
      if (outEl) outEl.value = '';
      const qw = document.getElementById('swapQuotesWrap'); if (qw) qw.style.display = 'none';
      const dw = document.getElementById('swapDetailsWrap'); if (dw) dw.style.display = 'none';
      swapSetStatus('');
      updateSwapCta();
      return;
    }

    const seq = ++swapState.quoteSeq;
    const cfg = SWAP_CHAINS[swapState.chainId];
    const slip = effectiveSlippageBps();
    swapSetStatus(`Comparing routes on ${cfg.shortName}...`);
    const btn = document.getElementById('swapActionBtn');
    if (btn && !swapState.busy && getAcc()) {
      btn.disabled = true;
      btn.textContent = 'Finding best rate...';
    }

    const [metricRes, veloraRes, sushiRes, kyberRes, lifiRes] = await Promise.allSettled([
      cfg.aggregators.metric ? fetchMetricQuote(swapState.chainId, swapState.tokenIn, swapState.tokenOut, amountRaw, slip) : Promise.reject(),
      cfg.aggregators.velora ? fetchVeloraQuote(swapState.chainId, swapState.tokenIn, swapState.tokenOut, amountRaw, slip) : Promise.reject(),
      cfg.aggregators.sushi ? fetchSushiQuote(swapState.chainId, swapState.tokenIn, swapState.tokenOut, amountRaw, slip) : Promise.reject(),
      cfg.aggregators.kyber ? fetchKyberQuote(swapState.chainId, swapState.tokenIn, swapState.tokenOut, amountRaw, slip) : Promise.reject(),
      cfg.aggregators.lifi ? fetchLifiQuote(swapState.chainId, swapState.tokenIn, swapState.tokenOut, amountRaw, slip) : Promise.reject()
    ]);

    if (seq !== swapState.quoteSeq) return;
    swapState.quotes = {
      metric: metricRes.status === 'fulfilled' ? metricRes.value : null,
      velora: veloraRes.status === 'fulfilled' ? veloraRes.value : null,
      sushi: sushiRes.status === 'fulfilled' ? sushiRes.value : null,
      kyber: kyberRes.status === 'fulfilled' ? kyberRes.value : null,
      lifi: lifiRes.status === 'fulfilled' ? lifiRes.value : null
    };
    const anyQuote = Object.values(swapState.quotes).some(Boolean);
    swapSetStatus(anyQuote ? '' : 'No route available for this pair/amount.', anyQuote ? '' : 'err');
    renderSwapQuotes();
  }

  function renderSwapQuotes() {
    const entries = [
      { key: 'metric', title: swapState.quotes.metric?.label || 'Metric', q: swapState.quotes.metric },
      { key: 'velora', title: swapState.quotes.velora?.label || 'Velora', q: swapState.quotes.velora },
      { key: 'sushi', title: 'Sushi v7', q: swapState.quotes.sushi },
      { key: 'kyber', title: 'KyberSwap', q: swapState.quotes.kyber },
      { key: 'lifi', title: swapState.quotes.lifi?.label || 'LI.FI', q: swapState.quotes.lifi }
    ].filter((x) => !!x.q);

    entries.sort((a, b) => (b.q.amountOut > a.q.amountOut ? 1 : b.q.amountOut < a.q.amountOut ? -1 : 0));

    const qw = document.getElementById('swapQuotesWrap');
    const dw = document.getElementById('swapDetailsWrap');
    const outEl = document.getElementById('swapAmountOut');

    const bestAgg = entries.length ? entries[0].key : null;
    const chosen = (swapState.providerMode !== 'best' && swapState.quotes[swapState.providerMode])
      ? swapState.providerMode
      : bestAgg;
    swapState.selectedAgg = chosen;

    const activeQ = chosen ? swapState.quotes[chosen] : null;
    if (outEl) {
      outEl.value = activeQ ? formatUnits(activeQ.amountOut, swapState.tokenOut.decimals, 6) : '';
    }

    if (qw && entries.length) {
      qw.innerHTML = entries.map((e, idx) => {
        const isBest = idx === 0 && entries.length > 1;
        const isSel = e.key === chosen;
        return `<div class="swap-quote-row ${isSel ? 'selected' : ''}" data-quote-agg="${e.key}">
          <span class="swap-quote-name">${e.title}${isBest ? ' <span class="swap-best-tag">BEST</span>' : ''}</span>
          <span class="swap-quote-val">${formatUnits(e.q.amountOut, swapState.tokenOut.decimals, 7)} ${swapState.tokenOut.symbol}</span>
        </div>`;
      }).join('');
      qw.style.display = 'flex';
      qw.querySelectorAll('.swap-quote-row').forEach((row) => {
        row.addEventListener('click', () => setSwapProvider(row.dataset.quoteAgg));
      });
    } else if (qw) {
      qw.style.display = 'none';
    }

    if (dw && activeQ) {
      document.getElementById('swapRouteName').textContent = activeQ.label;
      document.getElementById('swapMinOut').textContent = formatUnits(activeQ.minOut, swapState.tokenOut.decimals, 7) + ' ' + swapState.tokenOut.symbol;
      document.getElementById('swapSlipDisplay').textContent = isWrapUnwrapPair() ? '0% (1:1)' : (swapState.slippageBps / 100) + '%';
      let warnEl = document.getElementById('swapImpactWarn');
      if (!warnEl) {
        warnEl = document.createElement('div');
        warnEl.id = 'swapImpactWarn';
        warnEl.className = 'swap-impact-warn';
        dw.appendChild(warnEl);
      }
      if (activeQ.impactPct !== null && activeQ.impactPct >= 5) {
        warnEl.style.display = 'block';
        warnEl.textContent = `⚠ High price impact (-${activeQ.impactPct.toFixed(1)}%). This pool has low liquidity for this amount.`;
      } else {
        warnEl.style.display = 'none';
      }
      dw.style.display = 'flex';
    } else if (dw) {
      dw.style.display = 'none';
    }
    updateSwapCta();
  }

  function setSwapProvider(mode) {
    swapState.providerMode = mode;
    document.querySelectorAll('.prov-btn').forEach((b) => b.classList.toggle('active', b.dataset.prov === mode));
    renderSwapQuotes();
  }

  function updateSwapCta() {
    const btn = document.getElementById('swapActionBtn');
    if (!btn || swapState.busy) return;
    if (!getAcc()) {
      btn.disabled = false;
      btn.textContent = 'Connect Wallet to Swap';
      return;
    }
    const amountRaw = parseUnits(document.getElementById('swapAmountIn')?.value || '', swapState.tokenIn.decimals);
    if (amountRaw <= 0n) {
      btn.disabled = true;
      btn.textContent = 'Enter an amount';
      return;
    }
    if (swapState.balInRaw > 0n && amountRaw > swapState.balInRaw) {
      btn.disabled = true;
      btn.textContent = `Insufficient ${swapState.tokenIn.symbol} balance`;
      return;
    }
    const q = swapState.selectedAgg ? swapState.quotes[swapState.selectedAgg] : null;
    if (!q) {
      btn.disabled = true;
      btn.textContent = 'No route found';
      return;
    }
    btn.disabled = false;
    const names = { metric: 'Metric', lifi: 'LI.FI', kyber: 'KyberSwap', velora: 'Velora', sushi: 'Sushi' };
    btn.textContent = `Swap ${swapState.tokenIn.symbol} → ${swapState.tokenOut.symbol} via ${names[q.agg] || q.agg}`;
  }

  async function buildSwapTx(chainId, agg, tokenIn, tokenOut, amountRaw, slipBps, acc) {
    if (agg === 'lifi') {
      const fresh = await fetchLifiQuote(chainId, tokenIn, tokenOut, amountRaw, slipBps);
      if (!fresh.txRequest) throw new Error('LI.FI did not return transaction data');
      return {
        to: fresh.txRequest.to,
        data: fresh.txRequest.data,
        value: fresh.txRequest.value || '0x0',
        spender: fresh.spender,
        expectedOut: fresh.amountOut
      };
    }
    if (agg === 'metric') {
      const fresh = await fetchMetricQuote(chainId, tokenIn, tokenOut, amountRaw, slipBps);
      const leg = fresh.metricLeg;
      const deadline = Math.floor(Date.now() / 1000) + 600;
      return {
        to: METRIC_ROUTER,
        data: encodeMetricExactInputSingle({
          pool: leg.poolAddress,
          tokenIn: leg.tokenIn,
          tokenOut: leg.tokenOut,
          zeroForOne: !!leg.zeroForOne,
          amountIn: leg.amountIn,
          amountOutMinimum: fresh.minOut,
          recipient: acc,
          deadline,
          priceLimitX64: leg.priceLimitX64 || '0'
        }),
        value: '0x0',
        spender: METRIC_ROUTER,
        expectedOut: fresh.amountOut
      };
    }
    if (agg === 'velora') {
      const fresh = await fetchVeloraQuote(chainId, tokenIn, tokenOut, amountRaw, slipBps);
      const bRes = await fetch(`https://api.paraswap.io/transactions/${chainId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          srcToken: tokenIn.address,
          destToken: tokenOut.address,
          srcAmount: amountRaw.toString(),
          priceRoute: fresh.priceRoute,
          userAddress: acc,
          slippage: slipBps,
          partner: 'mintin',
          ignoreChecks: true
        })
      });
      if (!bRes.ok) throw new Error('Velora build HTTP ' + bRes.status);
      const bd = await bRes.json();
      if (!bd?.to || !bd?.data) throw new Error('Velora build failed');
      return {
        to: bd.to,
        data: bd.data,
        value: '0x' + BigInt(bd.value || '0').toString(16),
        spender: fresh.spender || bd.to,
        expectedOut: fresh.amountOut
      };
    }
    if (agg === 'sushi') {
      const qs = new URLSearchParams({
        tokenIn: tokenIn.address,
        tokenOut: tokenOut.address,
        amount: amountRaw.toString(),
        maxSlippage: (slipBps / 10000).toString(),
        sender: acc
      });
      const bRes = await fetch(`https://api.sushi.com/swap/v7/${chainId}?` + qs.toString());
      if (!bRes.ok) throw new Error('Sushi build HTTP ' + bRes.status);
      const bd = await bRes.json();
      if (bd?.status !== 'Success' || !bd?.tx?.to || !bd?.tx?.data) throw new Error('Sushi build failed');
      return {
        to: bd.tx.to,
        data: bd.tx.data,
        value: '0x' + BigInt(bd.tx.value || '0').toString(16),
        spender: bd.tx.to,
        expectedOut: BigInt(bd.assumedAmountOut || 0)
      };
    }
    // KyberSwap
    const fresh = await fetchKyberQuote(chainId, tokenIn, tokenOut, amountRaw, slipBps);
    const bRes = await fetch(`https://aggregator-api.kyberswap.com/${fresh.kyberSlug}/api/v1/route/build`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-client-id': 'mintin' },
      body: JSON.stringify({
        routeSummary: fresh.routeSummary,
        sender: acc,
        recipient: acc,
        slippageTolerance: slipBps,
        source: 'mintin'
      })
    });
    if (!bRes.ok) throw new Error('KyberSwap build HTTP ' + bRes.status);
    const bJson = await bRes.json();
    const bd = bJson?.data;
    if (!bd?.data || !bd?.routerAddress) throw new Error('KyberSwap build failed');
    return {
      to: bd.routerAddress,
      data: bd.data,
      value: '0x' + BigInt(bd.transactionValue || '0').toString(16),
      spender: bd.routerAddress,
      expectedOut: fresh.amountOut
    };
  }

  async function handleSwapAction() {
    if (!getAcc()) {
      await window.mintinWallet?.connect?.();
      return;
    }
    const activeQ = swapState.selectedAgg ? swapState.quotes[swapState.selectedAgg] : null;
    if (!activeQ) return;
    const amountRaw = parseUnits(document.getElementById('swapAmountIn').value, swapState.tokenIn.decimals);
    if (amountRaw <= 0n) return;

    const btn = document.getElementById('swapActionBtn');
    swapState.busy = true;
    btn.disabled = true;
    try {
      const eth = getProv();
      const acc = getAcc();
      const cfg = SWAP_CHAINS[swapState.chainId];
      swapSetStatus(`Switching wallet to ${cfg.shortName}...`);
      await ensureWalletChain(eth, swapState.chainId);

      swapSetStatus(`Building ${activeQ.agg.toUpperCase()} transaction...`);
      const built = await buildSwapTx(
        swapState.chainId,
        activeQ.agg,
        swapState.tokenIn,
        swapState.tokenOut,
        amountRaw,
        effectiveSlippageBps(),
        acc
      );

      await ensureAllowance(eth, swapState.chainId, swapState.tokenIn, built.spender, amountRaw, swapSetStatus);

      swapSetStatus('Confirm swap in your wallet...');
      const txHash = await eth.request({
        method: 'eth_sendTransaction',
        params: [{
          from: acc,
          to: built.to,
          data: built.data,
          value: built.value,
          chainId: '0x' + swapState.chainId.toString(16)
        }]
      });
      window.mintinWallet?.track?.('swap', {
        chainId: swapState.chainId,
        contractId: `${activeQ.agg}:${swapState.tokenIn.symbol}->${swapState.tokenOut.symbol}`,
        txHash
      });
      swapSetStatus(`✓ Swap submitted! <a href="${cfg.explorer}/tx/${txHash}" target="_blank" rel="noopener">View on Explorer ↗</a>`, 'ok');
      setTimeout(refreshSwapBalances, 4000);
    } catch (err) {
      const msg = err?.code === 4001 ? 'Transaction rejected in wallet.' : (err?.message || 'Swap failed.');
      swapSetStatus(msg, 'err');
    } finally {
      swapState.busy = false;
      updateSwapCta();
    }
  }

  // ---------- Token Picker Modal ----------
  function openTokenPicker(side) {
    swapState.pickerSide = side;
    const ov = document.getElementById('tokenPickerOverlay');
    const srch = document.getElementById('tpSearchInput');
    const chips = document.getElementById('tpChips');
    if (!ov || !srch || !chips) return;
    const list = getChainTokens(swapState.chainId);
    chips.innerHTML = list.slice(0, 8).map((t) =>
      `<button type="button" class="tp-chip" data-addr="${t.address}">${tokIconHtml(t)}<span>${t.symbol}</span></button>`
    ).join('');
    chips.querySelectorAll('.tp-chip').forEach((btn) => {
      btn.addEventListener('click', () => selectSwapTokenByAddr(btn.dataset.addr));
    });
    srch.value = '';
    ov.style.display = 'flex';
    renderTokenPickerList('');
    loadTokensForChain(swapState.chainId).then(() => {
      renderTokenPickerList(srch.value);
      refreshTokenPickerBalances();
    });
    refreshTokenPickerBalances();
    setTimeout(() => srch.focus(), 50);
  }

  function closeTokenPicker() {
    const ov = document.getElementById('tokenPickerOverlay');
    if (ov) ov.style.display = 'none';
  }

  async function refreshTokenPickerBalances() {
    const acc = getAcc();
    if (!acc) { swapState.pickerBalances.clear(); return; }
    const key = `${swapState.chainId}:${acc.toLowerCase()}`;
    swapState.pickerBalKey = key;
    const list = getChainTokens(swapState.chainId).slice(0, 20);
    for (let i = 0; i < list.length; i += 6) {
      if (swapState.pickerBalKey !== key) return;
      const batch = list.slice(i, i + 6);
      await Promise.allSettled(batch.map(async (t) => {
        const raw = await fetchTokenBalance(swapState.chainId, t);
        const text = formatUnits(raw, t.decimals, raw > 0n ? 5 : 0);
        const num = Number(text) || 0;
        const usd = num * (Number(t.priceUSD || 0) || 0);
        swapState.pickerBalances.set(`${swapState.chainId}:${t.address.toLowerCase()}`, { raw, num, usd, text: raw > 0n ? text : '0' });
      }));
      const ov = document.getElementById('tokenPickerOverlay');
      if (ov && ov.style.display === 'flex') {
        renderTokenPickerList(document.getElementById('tpSearchInput')?.value || '');
      }
    }
  }

  function renderTokenPickerList(query) {
    const listEl = document.getElementById('tpList');
    const lbl = document.getElementById('tpCountLabel');
    if (!listEl) return;
    const all = getChainTokens(swapState.chainId);
    const q = String(query || '').trim().toLowerCase();
    const filtered = q
      ? all.filter((t) =>
          (t.symbol || '').toLowerCase().includes(q) ||
          (t.name || '').toLowerCase().includes(q) ||
          (t.address || '').toLowerCase().includes(q)
        )
      : all;
    if (lbl) lbl.textContent = `${filtered.length} ${SWAP_CHAINS[swapState.chainId].shortName} tokens`;
    if (!filtered.length) {
      listEl.innerHTML = `<div style="padding:22px;text-align:center;color:rgba(148,163,184,0.75);font-size:13px;">No token found.</div>`;
      return;
    }
    const sorted = [...filtered].sort((a, b) => {
      if (a.native && !b.native) return -1;
      if (!a.native && b.native) return 1;
      const ba = swapState.pickerBalances.get(`${swapState.chainId}:${a.address.toLowerCase()}`);
      const bb = swapState.pickerBalances.get(`${swapState.chainId}:${b.address.toLowerCase()}`);
      const ha = !!(ba && ba.raw > 0n);
      const hb = !!(bb && bb.raw > 0n);
      if (ha && !hb) return -1;
      if (!ha && hb) return 1;
      return 0;
    });

    listEl.innerHTML = sorted.slice(0, 100).map((t) => {
      const bal = swapState.pickerBalances.get(`${swapState.chainId}:${t.address.toLowerCase()}`);
      const right = bal && bal.raw > 0n
        ? `<div style="color:#f8fafc;font-weight:600;">${bal.text}</div>`
        : `<span style="opacity:.4">${getAcc() ? '0' : '—'}</span>`;
      return `<button type="button" class="tp-row" data-addr="${t.address}">
        <span class="tp-row-left">
          ${tokIconHtml(t, 'tp-row-img', 'tp-row-fb')}
          <span>
            <div class="tp-row-sym">${t.symbol}</div>
            <div class="tp-row-name">${t.name || t.symbol}</div>
          </span>
        </span>
        <span class="tp-row-price">${right}</span>
      </button>`;
    }).join('');
    listEl.querySelectorAll('.tp-row').forEach((row) => {
      row.addEventListener('click', () => selectSwapTokenByAddr(row.dataset.addr));
    });
  }

  function selectSwapTokenByAddr(addr) {
    const all = getChainTokens(swapState.chainId);
    const chosen = all.find((t) => t.address.toLowerCase() === addr.toLowerCase());
    if (!chosen) return;
    if (swapState.pickerSide === 'in') {
      if (chosen.address.toLowerCase() === swapState.tokenOut.address.toLowerCase()) {
        swapState.tokenOut = swapState.tokenIn;
      }
      swapState.tokenIn = chosen;
    } else {
      if (chosen.address.toLowerCase() === swapState.tokenIn.address.toLowerCase()) {
        swapState.tokenIn = swapState.tokenOut;
      }
      swapState.tokenOut = chosen;
    }
    updateSwapTokenButtons();
    closeTokenPicker();
    refreshSwapBalances();
    scheduleSwapQuote(120);
  }

  // ---------- Metric Multi-Chain Auto-Loop (Stock Markets) ----------
  const metricLoop = {
    chainId: 8453,
    cache: new Map(), // chainId -> { pools, tokens }
    tokenCount: 5,
    hops: [],
    running: false,
    stopRequested: false,
    currentIdx: 0,
    carryAmtRaw: 0n,
    startBalRaw: 0n,
    startDecimals: 6
  };

  function loopSetStatus(html, cls = '') {
    const el = document.getElementById('loopStatus');
    if (!el) return;
    el.className = 'swap-status' + (cls ? ' ' + cls : '');
    el.innerHTML = html;
  }

  async function loadMetricPools(chainId = metricLoop.chainId) {
    metricLoop.chainId = Number(chainId);
    document.querySelectorAll('#metricLoopNetPills .loop-net-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.chain) === metricLoop.chainId);
    });
    renderSavedLoopSelector('metric');

    if (!metricLoop.cache.has(metricLoop.chainId)) {
      loopSetStatus(`Fetching live Metric pools on ${SWAP_CHAINS[metricLoop.chainId].shortName}...`);
      try {
        const r = await fetch(`https://api.metric.xyz/public/v1/evm/${metricLoop.chainId}/metadata`);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const d = await r.json();
        const all = Array.isArray(d?.data) ? d.data : [];
        const active = all.filter((p) => p && p.pauseLevel === 0 && !p.dormant && p.priceProviderStatus === 'healthy');

        const byPair = new Map();
        const tokens = new Map();
        for (const p of active) {
          const a = String(p.token0 || '').toLowerCase();
          const b = String(p.token1 || '').toLowerCase();
          if (!a || !b) continue;
          const key = a < b ? `${a}_${b}` : `${b}_${a}`;
          const vol = Number(p.volumeByWindow?.['24h'] || 0);
          if (!byPair.has(key) || vol > Number(byPair.get(key).volumeByWindow?.['24h'] || 0)) {
            byPair.set(key, p);
          }
          if (!tokens.has(a)) {
            tokens.set(a, { address: p.token0, symbol: p.token0Symbol || 'TKN', decimals: Number(p.token0Decimals ?? 18), usdPrice: Number(p.token0FiatPrice || 0) });
          } else if (p.token0FiatPrice) {
            tokens.get(a).usdPrice = Number(p.token0FiatPrice);
          }
          if (!tokens.has(b)) {
            tokens.set(b, { address: p.token1, symbol: p.token1Symbol || 'TKN', decimals: Number(p.token1Decimals ?? 18), usdPrice: Number(p.token1FiatPrice || 0) });
          } else if (p.token1FiatPrice) {
            tokens.get(b).usdPrice = Number(p.token1FiatPrice);
          }
        }
        const pools = Array.from(byPair.values()).sort((x, y) => Number(y.volumeByWindow?.['24h'] || 0) - Number(x.volumeByWindow?.['24h'] || 0));
        metricLoop.cache.set(metricLoop.chainId, { pools, tokens });
        loopSetStatus('');
      } catch (err) {
        loopSetStatus('Failed to load Metric pools: ' + (err?.message || err), 'err');
        return;
      }
    }

    const { tokens } = metricLoop.cache.get(metricLoop.chainId);
    const sel = document.getElementById('loopStartToken');
    if (sel) {
      const pref = ['USDC', 'USDT', 'USDG', 'FRXUSD', 'WETH', 'WBNB'];
      const toks = Array.from(tokens.values()).sort((a, b) => {
        const ia = pref.indexOf(a.symbol);
        const ib = pref.indexOf(b.symbol);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.symbol.localeCompare(b.symbol);
      });
      sel.innerHTML = toks.map((t) => `<option value="${t.address}">${t.symbol}</option>`).join('');
    }
    refreshMetricLoopBalance();
    rebuildMetricLoop();
  }

  async function refreshMetricLoopBalance() {
    const el = document.getElementById('loopStartBal');
    const sel = document.getElementById('loopStartToken');
    const cached = metricLoop.cache.get(metricLoop.chainId);
    if (!el || !sel || !sel.value || !cached) return;
    const tok = cached.tokens.get(sel.value.toLowerCase());
    if (!tok) return;
    metricLoop.startDecimals = tok.decimals;
    if (!getAcc()) { el.textContent = ''; metricLoop.startBalRaw = 0n; return; }
    const raw = await fetchTokenBalance(metricLoop.chainId, { address: tok.address, native: false });
    metricLoop.startBalRaw = raw;
    el.textContent = 'Bal: ' + formatUnits(raw, tok.decimals, 5);
  }

  function findMetricPool(addrA, addrB, poolList) {
    const a = addrA.toLowerCase();
    const b = addrB.toLowerCase();
    return poolList.find((p) => {
      const t0 = String(p.token0 || '').toLowerCase();
      const t1 = String(p.token1 || '').toLowerCase();
      return (t0 === a && t1 === b) || (t0 === b && t1 === a);
    }) || null;
  }

  function rebuildMetricLoop() {
    if (metricLoop.running) return;
    const cached = metricLoop.cache.get(metricLoop.chainId);
    const sel = document.getElementById('loopStartToken');
    if (!cached || !sel || !sel.value || !cached.pools.length) return;

    const { pools, tokens } = cached;
    const startAddr = sel.value.toLowerCase();
    const startTok = tokens.get(startAddr);
    if (!startTok) return;

    const stocksOnly = !!document.getElementById('loopStocksOnly')?.checked;
    const wantReturn = !!document.getElementById('loopReturnStart')?.checked;
    const skipLow = !!document.getElementById('loopSkipLowLiq')?.checked;

    const amtNum = parseFloat(document.getElementById('loopAmountIn')?.value || '0') || 0;
    const estUsd = amtNum * (startTok.usdPrice || (/USD/.test(startTok.symbol) ? 1 : 0));
    const filterLow = skipLow && estUsd >= 10;

    let activePools = filterLow ? pools.filter((p) => Number(p.volumeByWindow?.['24h'] || 0) >= 100000) : pools;
    // Fallback if strict 100k filter leaves zero stock pools (e.g., Robinhood or Eth stocks)
    if (stocksOnly) {
      const stockPools = activePools.filter((p) => isStockSymbol(p.token0Symbol) || isStockSymbol(p.token1Symbol));
      if (!stockPools.length && filterLow) {
        activePools = pools;
      }
    }

    const noteEl = document.getElementById('loopLiquidityNote');
    if (noteEl) {
      noteEl.textContent = `${SWAP_CHAINS[metricLoop.chainId].shortName} · ${stocksOnly ? 'Stock market tokens only' : 'All Metric tokens'} (${activePools.length} active pools)`;
    }

    // Determine hub token on this chain (prefer USDC / USDT / USDG / FRXUSD)
    const hubSym = SWAP_CHAINS[metricLoop.chainId]?.hubSymbol || 'USDC';
    let hubTok = Array.from(tokens.values()).find((t) => t.symbol.toUpperCase() === hubSym.toUpperCase())
      || Array.from(tokens.values()).find((t) => ['USDC', 'USDT', 'USDG', 'FRXUSD'].includes(t.symbol.toUpperCase()))
      || startTok;
    const hubAddr = hubTok.address.toLowerCase();

    const orderedTargets = [];
    const seen = new Set([startAddr]);
    for (const p of activePools) {
      for (const rawAddr of [p.token0, p.token1]) {
        const k = String(rawAddr || '').toLowerCase();
        if (seen.has(k)) continue;
        const tok = tokens.get(k);
        if (!tok) continue;
        if (stocksOnly && !isStockSymbol(tok.symbol)) continue;
        if (findMetricPool(startAddr, k, activePools) || findMetricPool(hubAddr, k, activePools)) {
          seen.add(k);
          orderedTargets.push(tok);
        }
      }
    }

    const savedSel = document.getElementById('metricSavedSelect');
    const saved = savedSel?.value === 'saved' ? getSavedLoop(`metric:${metricLoop.chainId}`) : null;
    const targets = saved
      ? saved.stocks.map((s) => tokens.get(s.address.toLowerCase()) || s)
      : orderedTargets.slice(0, Math.min(metricLoop.tokenCount, orderedTargets.length));
    const hops = [];
    let cur = startTok;

    const pushHop = (fromTok, toTok) => {
      if (!fromTok || !toTok || fromTok.address.toLowerCase() === toTok.address.toLowerCase()) return false;
      const pool = findMetricPool(fromTok.address, toTok.address, activePools);
      if (!pool) return false;
      hops.push({
        tokenIn: fromTok,
        tokenOut: toTok,
        poolAddress: pool.poolAddress,
        status: 'pending',
        txHash: '',
        note: ''
      });
      cur = toTok;
      return true;
    };

    for (const tgt of targets) {
      if (pushHop(cur, tgt)) continue;
      if (cur.address.toLowerCase() !== hubAddr) pushHop(cur, hubTok);
      pushHop(cur, tgt);
    }

    if (wantReturn && cur.address.toLowerCase() !== startAddr) {
      if (!pushHop(cur, startTok) && cur.address.toLowerCase() !== hubAddr) {
        pushHop(cur, hubTok);
        pushHop(cur, startTok);
      }
    }

    metricLoop.hops = hops;
    metricLoop.currentIdx = 0;
    metricLoop.carryAmtRaw = 0n;
    renderMetricLoopMap();
  }

  function renderMetricLoopMap() {
    const mapEl = document.getElementById('loopMap');
    const lbl = document.getElementById('loopProgressLabel');
    const pctEl = document.getElementById('loopProgressPct');
    const fill = document.getElementById('loopProgressFill');
    if (!mapEl) return;

    const total = metricLoop.hops.length;
    const doneCount = metricLoop.hops.filter((h) => h.status === 'done').length;
    const pct = total ? Math.round((doneCount / total) * 100) : 0;
    if (lbl) lbl.textContent = total ? `Step ${Math.min(doneCount + (metricLoop.running ? 1 : 0), total)} / ${total} (${doneCount} done)` : 'No stock route';
    if (pctEl) pctEl.textContent = pct + '%';
    if (fill) fill.style.width = pct + '%';

    if (!total) {
      mapEl.innerHTML = `<div style="text-align:center;color:rgba(148,163,184,0.75);font-size:12.5px;padding:14px;">No active Metric stock loop available for this start token.</div>`;
      return;
    }

    const exp = SWAP_CHAINS[metricLoop.chainId].explorer;
    mapEl.innerHTML = metricLoop.hops.map((h, i) => {
      const icon = h.status === 'done' ? '✓' : h.status === 'error' ? '!' : (i + 1);
      let rightHtml = h.note || 'Pending';
      if (h.status === 'done' && h.txHash) {
        rightHtml = `<a href="${exp}/tx/${h.txHash}" target="_blank" rel="noopener">Tx ↗</a>`;
      }
      return `<div class="loop-node ${h.status}">
        <span class="loop-node-left">
          <span class="loop-dot">${icon}</span>
          <span class="loop-pair">${h.tokenIn.symbol} → ${h.tokenOut.symbol}</span>
        </span>
        <span class="loop-node-state">${rightHtml}</span>
      </div>`;
    }).join('');
  }

  async function startMetricAutoLoop() {
    if (metricLoop.running) return;
    if (!getAcc()) {
      await window.mintinWallet?.connect?.();
      if (!getAcc()) return;
    }
    if (!metricLoop.hops.length) rebuildMetricLoop();
    if (!metricLoop.hops.length) return;

    const startTok = metricLoop.hops[0].tokenIn;
    const firstAmtRaw = parseUnits(document.getElementById('loopAmountIn')?.value || '', startTok.decimals);
    if (metricLoop.currentIdx === 0 && firstAmtRaw <= 0n) {
      loopSetStatus('Enter a valid starting amount.', 'err');
      return;
    }

    metricLoop.running = true;
    metricLoop.stopRequested = false;
    const startBtn = document.getElementById('loopStartBtn');
    const stopBtn = document.getElementById('loopStopBtn');
    if (startBtn) { startBtn.disabled = true; startBtn.textContent = 'Running Auto-Loop...'; }
    if (stopBtn) stopBtn.style.display = 'inline-block';

    try {
      const eth = getProv();
      const acc = getAcc();
      await ensureWalletChain(eth, metricLoop.chainId);

      for (let i = metricLoop.currentIdx; i < metricLoop.hops.length; i++) {
        if (metricLoop.stopRequested) {
          loopSetStatus('Auto-Loop paused. Click Start to resume.', '');
          break;
        }
        const hop = metricLoop.hops[i];
        metricLoop.currentIdx = i;
        hop.status = 'active';
        hop.note = 'Reading balance...';
        renderMetricLoopMap();

        const liveBal = await fetchTokenBalance(metricLoop.chainId, { address: hop.tokenIn.address, native: false });
        const desiredRaw = i === 0 ? firstAmtRaw : metricLoop.carryAmtRaw;
        if (desiredRaw <= 0n) throw new Error(`Missing tracked amount for ${hop.tokenIn.symbol}.`);
        const amountRaw = desiredRaw <= liveBal ? desiredRaw : liveBal;
        if (amountRaw <= 0n) throw new Error(`Zero ${hop.tokenIn.symbol} balance for step ${i + 1}`);

        hop.note = `Quote ${formatUnits(amountRaw, hop.tokenIn.decimals, 5)} ${hop.tokenIn.symbol}...`;
        renderMetricLoopMap();
        const qRes = await fetch(`https://api.metric.xyz/public/v1/evm/${metricLoop.chainId}/route`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tokenIn: hop.tokenIn.address,
            tokenOut: hop.tokenOut.address,
            amountIn: amountRaw.toString()
          })
        });
        if (!qRes.ok) {
          let errCode = '';
          let errMsg = `Metric HTTP ${qRes.status}`;
          try {
            const ej = await qRes.json();
            if (ej?.code) errCode = ej.code;
            if (ej?.error) errMsg = `Metric: ${ej.error}`;
          } catch {}
          if (qRes.status === 422 && (errCode === 'insufficient_liquidity' || errMsg.toLowerCase().includes('depth'))) {
            hop.status = 'done';
            hop.note = 'Skipped (no liquidity)';
            const nextHop = metricLoop.hops[i + 1];
            if (nextHop && nextHop.tokenIn.address.toLowerCase() === hop.tokenOut.address.toLowerCase()
                && nextHop.tokenOut.address.toLowerCase() === hop.tokenIn.address.toLowerCase()) {
              nextHop.status = 'done';
              nextHop.note = 'Skipped';
              metricLoop.currentIdx = i + 2;
              i++;
            } else {
              metricLoop.currentIdx = i + 1;
            }
            renderMetricLoopMap();
            continue;
          }
          throw new Error(errMsg);
        }

        const qJson = await qRes.json();
        const route = qJson?.routes?.[0];
        if (!qJson?.amountOut || !route?.legs?.length) {
          throw new Error(`No Metric route for ${hop.tokenIn.symbol} → ${hop.tokenOut.symbol}`);
        }
        const leg = route.legs[0];
        const maxLossPct = Number(document.getElementById('metricMaxLossSelect')?.value || 2);
        const impactPct = leg.priceImpactE6 !== undefined ? Math.abs(Number(leg.priceImpactE6)) / 10000 : 0;
        if (impactPct > maxLossPct) {
          hop.status = 'done';
          hop.note = `Skipped (impact ${impactPct.toFixed(1)}% > ${maxLossPct}%)`;
          const nextHop = metricLoop.hops[i + 1];
          if (nextHop && nextHop.tokenIn.address.toLowerCase() === hop.tokenOut.address.toLowerCase()
              && nextHop.tokenOut.address.toLowerCase() === hop.tokenIn.address.toLowerCase()) {
            nextHop.status = 'done';
            nextHop.note = 'Skipped';
            metricLoop.currentIdx = i + 2;
            i++;
          } else {
            metricLoop.currentIdx = i + 1;
          }
          renderMetricLoopMap();
          continue;
        }
        const expectedOutRaw = BigInt(qJson.amountOut);
        const minOut = (expectedOutRaw * BigInt(10000 - Math.max(50, swapState.slippageBps))) / 10000n;

        hop.note = `Approve ${hop.tokenIn.symbol}...`;
        renderMetricLoopMap();
        await ensureAllowance(eth, metricLoop.chainId, { address: hop.tokenIn.address, symbol: hop.tokenIn.symbol, native: false }, METRIC_ROUTER, amountRaw);

        const outBalBefore = await fetchTokenBalance(metricLoop.chainId, { address: hop.tokenOut.address, native: false });
        hop.note = `Confirm ${hop.tokenIn.symbol}...`;
        renderMetricLoopMap();

        const deadline = Math.floor(Date.now() / 1000) + 600;
        const callData = encodeMetricExactInputSingle({
          pool: leg.poolAddress,
          tokenIn: leg.tokenIn,
          tokenOut: leg.tokenOut,
          zeroForOne: !!leg.zeroForOne,
          amountIn: leg.amountIn,
          amountOutMinimum: minOut,
          recipient: acc,
          deadline,
          priceLimitX64: leg.priceLimitX64 || '0'
        });

        const txHash = await eth.request({
          method: 'eth_sendTransaction',
          params: [{
            from: acc,
            to: METRIC_ROUTER,
            data: callData,
            value: '0x0',
            chainId: '0x' + metricLoop.chainId.toString(16)
          }]
        });
        hop.txHash = txHash;
        hop.note = 'Confirming...';
        renderMetricLoopMap();

        await waitForTxConfirmed(eth, txHash);
        window.mintinWallet?.track?.('metric_loop', {
          chainId: metricLoop.chainId,
          contractId: `${hop.tokenIn.symbol}->${hop.tokenOut.symbol}`,
          txHash
        });

        const outBalAfter = await fetchTokenBalance(metricLoop.chainId, { address: hop.tokenOut.address, native: false });
        const deltaOut = outBalAfter > outBalBefore ? (outBalAfter - outBalBefore) : 0n;
        metricLoop.carryAmtRaw = deltaOut > 0n ? deltaOut : expectedOutRaw;
        hop.status = 'done';
        hop.note = 'Done';
        metricLoop.currentIdx = i + 1;
        renderMetricLoopMap();

        // Persist confirmed healthy stock tokens in this Metric run
        const confirmedStocks = [];
        const seenStocks = new Set();
        metricLoop.hops.forEach((h) => {
          if (h.status === 'done' && h.txHash) {
            [h.tokenIn, h.tokenOut].forEach((t) => {
              if (!t || t.address.toLowerCase() === startTok.address.toLowerCase()) return;
              if (!isStockSymbol(t.symbol)) return;
              const k = t.address.toLowerCase();
              if (!seenStocks.has(k)) { seenStocks.add(k); confirmedStocks.push(t); }
            });
          }
        });
        if (confirmedStocks.length) {
          saveHealthyLoop(`metric:${metricLoop.chainId}`, startTok, confirmedStocks);
          renderSavedLoopSelector('metric');
        }
      }

      if (metricLoop.currentIdx >= metricLoop.hops.length) {
        loopSetStatus(`✓ Metric Auto-Loop complete! All ${metricLoop.hops.length} stock swaps confirmed.`, 'ok');
        metricLoop.currentIdx = 0;
        metricLoop.carryAmtRaw = 0n;
      }
      refreshMetricLoopBalance();
    } catch (err) {
      const hop = metricLoop.hops[metricLoop.currentIdx];
      const msg = err?.code === 4001 ? 'Rejected in wallet.' : (err?.message || 'Loop stopped.');
      if (hop && hop.status === 'active') {
        hop.status = 'error';
        hop.note = msg;
        renderMetricLoopMap();
      }
      loopSetStatus(msg + ' (Click Start to resume)', 'err');
    } finally {
      metricLoop.running = false;
      metricLoop.stopRequested = false;
      if (startBtn) {
        startBtn.disabled = false;
        startBtn.textContent = metricLoop.currentIdx > 0 ? `Resume from Step ${metricLoop.currentIdx + 1}` : 'Start Metric Auto-Loop';
      }
      if (stopBtn) stopBtn.style.display = 'none';
    }
  }

  // ---------- Ink Chain Auto-Loop (Stocks Only on 57073) ----------
  const inkLoop = {
    loaded: false,
    startTokens: [
      { symbol: 'USDC', name: 'USD Coin', address: '0x2D270e6886d130D724215A266106e6832161EAEd', decimals: 6 },
      { symbol: 'USDC.e', name: 'Bridged USDC', address: '0xF1815bd50389c46847f0Bda824eC8da914045D14', decimals: 6 },
      { symbol: 'WETH', name: 'Wrapped Ether', address: '0x4200000000000000000000000000000000000006', decimals: 18 }
    ],
    stocks: [...INK_CURATED_STOCKS],
    tokenCount: 5,
    hops: [],
    running: false,
    stopRequested: false,
    currentIdx: 0,
    carryAmtRaw: 0n,
    startBalRaw: 0n,
    startDecimals: 6
  };

  function inkLoopSetStatus(html, cls = '') {
    const el = document.getElementById('inkLoopStatus');
    if (!el) return;
    el.className = 'swap-status' + (cls ? ' ' + cls : '');
    el.innerHTML = html;
  }

  async function loadInkStocksForLoop() {
    renderSavedLoopSelector('ink');
    if (!inkLoop.loaded) {
      inkLoopSetStatus('Loading Ink xStocks...');
      await loadTokensForChain(57073);
      const all = getChainTokens(57073);
      const byAddr = new Map();
      INK_CURATED_STOCKS.forEach((s) => byAddr.set(s.address.toLowerCase(), { ...s }));
      all.forEach((t) => {
        if (/xStock/i.test(t.name || '') && t.address && !byAddr.has(t.address.toLowerCase())) {
          byAddr.set(t.address.toLowerCase(), t);
        }
      });
      inkLoop.stocks = Array.from(byAddr.values());
      inkLoop.loaded = true;
      inkLoopSetStatus('');
    }

    const sel = document.getElementById('inkLoopStartToken');
    if (sel && !sel.options.length) {
      sel.innerHTML = inkLoop.startTokens.map((t) => `<option value="${t.address}">${t.symbol}</option>`).join('');
    }
    refreshInkLoopBalance();
    if (!inkLoop.hops.length) rebuildInkLoop();
  }

  async function refreshInkLoopBalance() {
    const el = document.getElementById('inkLoopStartBal');
    const sel = document.getElementById('inkLoopStartToken');
    if (!el || !sel || !sel.value) return;
    const tok = inkLoop.startTokens.find((t) => t.address.toLowerCase() === sel.value.toLowerCase());
    if (!tok) return;
    inkLoop.startDecimals = tok.decimals;
    if (!getAcc()) { el.textContent = ''; inkLoop.startBalRaw = 0n; return; }
    const raw = await fetchTokenBalance(57073, { address: tok.address, native: false });
    inkLoop.startBalRaw = raw;
    el.textContent = 'Bal: ' + formatUnits(raw, tok.decimals, 5);
  }

  function rebuildInkLoop() {
    if (inkLoop.running) return;
    const sel = document.getElementById('inkLoopStartToken');
    if (!sel || !sel.value) return;
    const startTok = inkLoop.startTokens.find((t) => t.address.toLowerCase() === sel.value.toLowerCase()) || inkLoop.startTokens[0];
    const wantReturn = !!document.getElementById('inkLoopReturnStart')?.checked;
    const doShuffle = !!document.getElementById('inkLoopShuffle')?.checked;

    // Prioritize liquid curated xStocks first, optionally shuffled
    let pool = [...INK_CURATED_STOCKS];
    if (doShuffle) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }
    if (inkLoop.tokenCount > pool.length) {
      const seen = new Set(pool.map((x) => x.address.toLowerCase()));
      inkLoop.stocks.forEach((s) => {
        if (!seen.has(s.address.toLowerCase())) pool.push(s);
      });
    }
    const savedSel = document.getElementById('inkSavedSelect');
    const saved = savedSel?.value === 'saved' ? getSavedLoop('ink:57073') : null;
    const targets = saved
      ? [...saved.stocks]
      : pool.slice(0, Math.min(inkLoop.tokenCount, pool.length));
    const hops = [];

    // Always route via Start Token hub (Start -> Stock -> Start) to avoid illiquid direct StockA -> StockB pools
    targets.forEach((tgt, idx) => {
      hops.push({
        kind: 'buy',
        tokenIn: startTok,
        tokenOut: tgt,
        status: 'pending',
        txHash: '',
        note: ''
      });
      if (wantReturn || idx < targets.length - 1) {
        hops.push({
          kind: 'sell',
          tokenIn: tgt,
          tokenOut: startTok,
          status: 'pending',
          txHash: '',
          note: ''
        });
      }
    });

    inkLoop.hops = hops;
    inkLoop.currentIdx = 0;
    inkLoop.carryAmtRaw = 0n;
    const noteEl = document.getElementById('inkLoopNote');
    if (noteEl) noteEl.textContent = `${targets.length} Ink stocks queued (${hops.length} swaps via ${startTok.symbol} hub · illiquid pools auto-skipped)`;
    renderInkLoopMap();
  }

  function renderInkLoopMap() {
    const mapEl = document.getElementById('inkLoopMap');
    const lbl = document.getElementById('inkLoopProgressLabel');
    const pctEl = document.getElementById('inkLoopProgressPct');
    const fill = document.getElementById('inkLoopProgressFill');
    if (!mapEl) return;

    const total = inkLoop.hops.length;
    const doneCount = inkLoop.hops.filter((h) => h.status === 'done').length;
    const pct = total ? Math.round((doneCount / total) * 100) : 0;
    if (lbl) lbl.textContent = total ? `Step ${Math.min(doneCount + (inkLoop.running ? 1 : 0), total)} / ${total} (${doneCount} done)` : 'No route';
    if (pctEl) pctEl.textContent = pct + '%';
    if (fill) fill.style.width = pct + '%';

    const exp = SWAP_CHAINS[57073].explorer;
    mapEl.innerHTML = inkLoop.hops.map((h, i) => {
      const icon = h.status === 'done' ? '✓' : h.status === 'error' ? '!' : (i + 1);
      let rightHtml = h.note || 'Pending';
      if (h.status === 'done' && h.txHash) {
        rightHtml = `<a href="${exp}/tx/${h.txHash}" target="_blank" rel="noopener">Tx ↗</a>`;
      }
      return `<div class="loop-node ${h.status}">
        <span class="loop-node-left">
          <span class="loop-dot">${icon}</span>
          <span class="loop-pair">${h.tokenIn.symbol} → ${h.tokenOut.symbol}</span>
        </span>
        <span class="loop-node-state">${rightHtml}</span>
      </div>`;
    }).join('');
  }

  async function bestInkQuote(tokenIn, tokenOut, amountRaw, slipBps) {
    const [kyberRes, lifiRes] = await Promise.allSettled([
      fetchKyberQuote(57073, tokenIn, tokenOut, amountRaw, slipBps),
      fetchLifiQuote(57073, tokenIn, tokenOut, amountRaw, slipBps)
    ]);
    const candidates = [];
    if (kyberRes.status === 'fulfilled') candidates.push(kyberRes.value);
    if (lifiRes.status === 'fulfilled') candidates.push(lifiRes.value);
    candidates.sort((a, b) => (b.amountOut > a.amountOut ? 1 : b.amountOut < a.amountOut ? -1 : 0));
    return candidates;
  }

  async function quoteAndBuildInkHop(tokenIn, tokenOut, amountRaw, slipBps, acc) {
    const candidates = await bestInkQuote(tokenIn, tokenOut, amountRaw, slipBps);
    if (!candidates.length) throw new Error(`No Ink route for ${tokenIn.symbol} → ${tokenOut.symbol}`);

    let lastErr = null;
    for (const q of candidates) {
      try {
        const built = await buildSwapTx(57073, q.agg, tokenIn, tokenOut, amountRaw, slipBps, acc);
        return { agg: q.agg, built };
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('Failed to build Ink swap');
  }

  async function checkInkRoundTripSafe(startTok, stockTok, amountRaw, slipBps, maxLossPct) {
    const buyCands = await bestInkQuote(startTok, stockTok, amountRaw, slipBps);
    if (!buyCands.length) return { ok: false, reason: 'no buy route' };
    const expectedStockOut = buyCands[0].amountOut;
    if (expectedStockOut <= 0n) return { ok: false, reason: 'zero output' };

    const sellCands = await bestInkQuote(stockTok, startTok, expectedStockOut, slipBps);
    if (!sellCands.length) return { ok: false, reason: 'no sell route' };
    const expectedBack = sellCands[0].amountOut;
    const lossPct = Number(((amountRaw - expectedBack) * 10000n) / amountRaw) / 100;
    if (!Number.isFinite(lossPct) || lossPct > maxLossPct) {
      return { ok: false, reason: `high loss -${Math.max(0, lossPct).toFixed(1)}%` };
    }
    return { ok: true, lossPct };
  }

  async function startInkAutoLoop() {
    if (inkLoop.running) return;
    if (!getAcc()) {
      await window.mintinWallet?.connect?.();
      if (!getAcc()) return;
    }
    if (!inkLoop.hops.length) rebuildInkLoop();
    if (!inkLoop.hops.length) return;

    const startTok = inkLoop.hops[0].tokenIn;
    const firstAmtRaw = parseUnits(document.getElementById('inkLoopAmountIn')?.value || '', startTok.decimals);
    if (inkLoop.currentIdx === 0 && firstAmtRaw <= 0n) {
      inkLoopSetStatus('Enter a valid starting amount.', 'err');
      return;
    }

    inkLoop.running = true;
    inkLoop.stopRequested = false;
    const startBtn = document.getElementById('inkLoopStartBtn');
    const stopBtn = document.getElementById('inkLoopStopBtn');
    if (startBtn) { startBtn.disabled = true; startBtn.textContent = 'Running Ink Auto-Loop...'; }
    if (stopBtn) stopBtn.style.display = 'inline-block';

    try {
      const eth = getProv();
      const acc = getAcc();
      await ensureWalletChain(eth, 57073);

      for (let i = inkLoop.currentIdx; i < inkLoop.hops.length; i++) {
        if (inkLoop.stopRequested) {
          inkLoopSetStatus('Ink Auto-Loop paused. Click Start to resume.', '');
          break;
        }
        const hop = inkLoop.hops[i];
        inkLoop.currentIdx = i;
        hop.status = 'active';
        hop.note = 'Reading balance...';
        renderInkLoopMap();

        const liveBal = await fetchTokenBalance(57073, { address: hop.tokenIn.address, native: false });
        const desiredRaw = i === 0 ? firstAmtRaw : inkLoop.carryAmtRaw;
        if (desiredRaw <= 0n) throw new Error(`Missing tracked amount for ${hop.tokenIn.symbol}.`);
        const amountRaw = desiredRaw <= liveBal ? desiredRaw : liveBal;
        if (amountRaw <= 0n) throw new Error(`Zero ${hop.tokenIn.symbol} balance for step ${i + 1}`);

        hop.note = `Checking liquidity (${hop.tokenIn.symbol} ↔ ${hop.tokenOut.symbol})...`;
        renderInkLoopMap();

        const slipBps = Math.max(50, swapState.slippageBps);
        const maxLossPct = Number(document.getElementById('inkMaxLossSelect')?.value || 2);

        // Mandatory pre-swap round-trip check before buying any stock
        if (hop.kind === 'buy') {
          const check = await checkInkRoundTripSafe(hop.tokenIn, hop.tokenOut, amountRaw, slipBps, maxLossPct);
          if (!check.ok) {
            hop.status = 'done';
            hop.note = `Skipped (${check.reason})`;
            const nextHop = inkLoop.hops[i + 1];
            if (nextHop && nextHop.kind === 'sell' && nextHop.tokenIn.address.toLowerCase() === hop.tokenOut.address.toLowerCase()) {
              nextHop.status = 'done';
              nextHop.note = 'Skipped';
              inkLoop.carryAmtRaw = amountRaw;
              inkLoop.currentIdx = i + 2;
              i++;
            } else {
              inkLoop.carryAmtRaw = amountRaw;
              inkLoop.currentIdx = i + 1;
            }
            renderInkLoopMap();
            continue;
          }
        }

        hop.note = `Quote ${hop.tokenIn.symbol} → ${hop.tokenOut.symbol}...`;
        renderInkLoopMap();
        const routeResult = await quoteAndBuildInkHop(hop.tokenIn, hop.tokenOut, amountRaw, slipBps, acc);

        const { agg, built } = routeResult;
        hop.note = `Approve (${agg.toUpperCase()})...`;
        renderInkLoopMap();
        await ensureAllowance(eth, 57073, { address: hop.tokenIn.address, symbol: hop.tokenIn.symbol, native: false }, built.spender, amountRaw);

        const outBalBefore = await fetchTokenBalance(57073, { address: hop.tokenOut.address, native: false });
        hop.note = `Confirm via ${agg.toUpperCase()}...`;
        renderInkLoopMap();

        const txHash = await eth.request({
          method: 'eth_sendTransaction',
          params: [{
            from: acc,
            to: built.to,
            data: built.data,
            value: built.value,
            chainId: '0x' + (57073).toString(16)
          }]
        });
        hop.txHash = txHash;
        hop.note = 'Confirming...';
        renderInkLoopMap();

        await waitForTxConfirmed(eth, txHash);
        window.mintinWallet?.track?.('ink_stock_loop', {
          chainId: 57073,
          contractId: `${agg}:${hop.tokenIn.symbol}->${hop.tokenOut.symbol}`,
          txHash
        });

        const outBalAfter = await fetchTokenBalance(57073, { address: hop.tokenOut.address, native: false });
        const deltaOut = outBalAfter > outBalBefore ? (outBalAfter - outBalBefore) : 0n;
        inkLoop.carryAmtRaw = deltaOut > 0n ? deltaOut : built.expectedOut;
        hop.status = 'done';
        hop.note = `Done (${agg.toUpperCase()})`;
        inkLoop.currentIdx = i + 1;
        renderInkLoopMap();

        // Persist confirmed healthy (non-skipped) Ink stocks
        const confirmedStocks = [];
        const seenStocks = new Set();
        inkLoop.hops.forEach((h) => {
          if (h.status === 'done' && h.txHash) {
            const st = h.kind === 'buy' ? h.tokenOut : h.tokenIn;
            if (st && st.address.toLowerCase() !== startTok.address.toLowerCase()) {
              const k = st.address.toLowerCase();
              if (!seenStocks.has(k)) { seenStocks.add(k); confirmedStocks.push(st); }
            }
          }
        });
        if (confirmedStocks.length) {
          saveHealthyLoop('ink:57073', startTok, confirmedStocks);
          renderSavedLoopSelector('ink');
        }
      }

      if (inkLoop.currentIdx >= inkLoop.hops.length) {
        inkLoopSetStatus(`✓ Ink Stock Auto-Loop complete! All ${inkLoop.hops.length} swaps confirmed.`, 'ok');
        inkLoop.currentIdx = 0;
        inkLoop.carryAmtRaw = 0n;
      }
      refreshInkLoopBalance();
    } catch (err) {
      const hop = inkLoop.hops[inkLoop.currentIdx];
      const msg = err?.code === 4001 ? 'Rejected in wallet.' : (err?.message || 'Ink loop stopped.');
      if (hop && hop.status === 'active') {
        hop.status = 'error';
        hop.note = msg;
        renderInkLoopMap();
      }
      inkLoopSetStatus(msg + ' (Click Start to resume)', 'err');
    } finally {
      inkLoop.running = false;
      inkLoop.stopRequested = false;
      if (startBtn) {
        startBtn.disabled = false;
        startBtn.textContent = inkLoop.currentIdx > 0 ? `Resume from Step ${inkLoop.currentIdx + 1}` : 'Start Ink Stock Auto-Loop';
      }
      if (stopBtn) stopBtn.style.display = 'none';
    }
  }

  // ---------- Mode Switching & Initialization ----------
  function switchSubMode(mode) {
    swapState.subMode = mode;
    document.getElementById('swapManualPanel').style.display = mode === 'manual' ? 'block' : 'none';
    document.getElementById('metricLoopPanel').style.display = mode === 'metric-loop' ? 'block' : 'none';
    document.getElementById('inkLoopPanel').style.display = mode === 'ink-loop' ? 'block' : 'none';
    document.querySelectorAll('.swap-mode-tab').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));

    if (mode === 'metric-loop') loadMetricPools(metricLoop.chainId);
    if (mode === 'ink-loop') loadInkStocksForLoop();
  }

  function initSwapModule() {
    if (swapState.initialized) return;
    const amtIn = document.getElementById('swapAmountIn');
    if (!amtIn) return;
    swapState.initialized = true;

    updateProviderButtonsForChain();
    updateSwapTokenButtons();
    loadTokensForChain(swapState.chainId);

    document.getElementById('swapChainSelect')?.addEventListener('change', (e) => onSwapChainChange(e.target.value));
    document.querySelectorAll('.slip-btn').forEach((b) => {
      b.addEventListener('click', () => {
        swapState.slippageBps = Number(b.dataset.bps);
        document.querySelectorAll('.slip-btn').forEach((x) => x.classList.toggle('active', x === b));
        scheduleSwapQuote(150);
      });
    });
    document.querySelectorAll('.swap-mode-tab').forEach((b) => {
      b.addEventListener('click', () => switchSubMode(b.dataset.mode));
    });
    document.querySelectorAll('.prov-btn').forEach((b) => {
      b.addEventListener('click', () => {
        if (!b.disabled) setSwapProvider(b.dataset.prov);
      });
    });

    amtIn.addEventListener('input', () => {
      amtIn.value = amtIn.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
      scheduleSwapQuote(450);
    });
    document.getElementById('swapTokenInBtn')?.addEventListener('click', () => openTokenPicker('in'));
    document.getElementById('swapTokenOutBtn')?.addEventListener('click', () => openTokenPicker('out'));
    document.getElementById('swapFlipBtn')?.addEventListener('click', () => {
      const tmp = swapState.tokenIn;
      swapState.tokenIn = swapState.tokenOut;
      swapState.tokenOut = tmp;
      updateSwapTokenButtons();
      refreshSwapBalances();
      scheduleSwapQuote(120);
    });
    document.getElementById('swapPct50Btn')?.addEventListener('click', () => {
      if (!getAcc() || swapState.balInRaw <= 0n) return;
      amtIn.value = formatUnits((swapState.balInRaw * 50n) / 100n, swapState.tokenIn.decimals, 6);
      scheduleSwapQuote(120);
    });
    document.getElementById('swapPctMaxBtn')?.addEventListener('click', () => {
      if (!getAcc() || swapState.balInRaw <= 0n) return;
      let usable = swapState.balInRaw;
      if (swapState.tokenIn.native) {
        const buf = 200000000000000n;
        usable = usable > buf ? usable - buf : 0n;
      }
      amtIn.value = formatUnits(usable, swapState.tokenIn.decimals, 6);
      scheduleSwapQuote(120);
    });
    document.getElementById('swapActionBtn')?.addEventListener('click', handleSwapAction);

    // Token Picker
    document.getElementById('tpCloseBtn')?.addEventListener('click', closeTokenPicker);
    document.getElementById('tokenPickerOverlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'tokenPickerOverlay') closeTokenPicker();
    });
    document.getElementById('tpSearchInput')?.addEventListener('input', (e) => renderTokenPickerList(e.target.value));

    // Metric Auto-Loop controls
    document.querySelectorAll('#metricLoopNetPills .loop-net-btn').forEach((b) => {
      b.addEventListener('click', () => {
        if (!metricLoop.running) loadMetricPools(Number(b.dataset.chain));
      });
    });
    document.getElementById('loopStartToken')?.addEventListener('change', () => {
      refreshMetricLoopBalance();
      rebuildMetricLoop();
    });
    document.getElementById('loopAmountIn')?.addEventListener('input', () => rebuildMetricLoop());
    document.getElementById('loopPct50Btn')?.addEventListener('click', () => {
      if (metricLoop.startBalRaw <= 0n) return;
      document.getElementById('loopAmountIn').value = formatUnits((metricLoop.startBalRaw * 50n) / 100n, metricLoop.startDecimals, 6);
      rebuildMetricLoop();
    });
    document.getElementById('loopPctMaxBtn')?.addEventListener('click', () => {
      if (metricLoop.startBalRaw <= 0n) return;
      document.getElementById('loopAmountIn').value = formatUnits(metricLoop.startBalRaw, metricLoop.startDecimals, 6);
      rebuildMetricLoop();
    });
    document.querySelectorAll('#loopCountPills .loop-count-btn').forEach((b) => {
      b.addEventListener('click', () => {
        metricLoop.tokenCount = Number(b.dataset.cnt);
        document.querySelectorAll('#loopCountPills .loop-count-btn').forEach((x) => x.classList.toggle('active', x === b));
        rebuildMetricLoop();
      });
    });
    document.getElementById('loopStocksOnly')?.addEventListener('change', rebuildMetricLoop);
    document.getElementById('loopReturnStart')?.addEventListener('change', rebuildMetricLoop);
    document.getElementById('loopSkipLowLiq')?.addEventListener('change', rebuildMetricLoop);
    document.getElementById('metricSavedSelect')?.addEventListener('change', rebuildMetricLoop);
    document.getElementById('metricSavedClearBtn')?.addEventListener('click', () => {
      deleteSavedLoop(`metric:${metricLoop.chainId}`);
      renderSavedLoopSelector('metric');
      rebuildMetricLoop();
    });
    document.getElementById('loopStartBtn')?.addEventListener('click', startMetricAutoLoop);
    document.getElementById('loopStopBtn')?.addEventListener('click', () => {
      metricLoop.stopRequested = true;
      loopSetStatus('Stopping after current step...');
    });

    // Ink Auto-Loop controls
    document.getElementById('inkLoopStartToken')?.addEventListener('change', () => {
      refreshInkLoopBalance();
      rebuildInkLoop();
    });
    document.getElementById('inkLoopAmountIn')?.addEventListener('input', () => rebuildInkLoop());
    document.getElementById('inkLoopPct50Btn')?.addEventListener('click', () => {
      if (inkLoop.startBalRaw <= 0n) return;
      document.getElementById('inkLoopAmountIn').value = formatUnits((inkLoop.startBalRaw * 50n) / 100n, inkLoop.startDecimals, 6);
      rebuildInkLoop();
    });
    document.getElementById('inkLoopPctMaxBtn')?.addEventListener('click', () => {
      if (inkLoop.startBalRaw <= 0n) return;
      document.getElementById('inkLoopAmountIn').value = formatUnits(inkLoop.startBalRaw, inkLoop.startDecimals, 6);
      rebuildInkLoop();
    });
    document.querySelectorAll('#inkLoopCountPills .loop-count-btn').forEach((b) => {
      b.addEventListener('click', () => {
        inkLoop.tokenCount = Number(b.dataset.cnt);
        document.querySelectorAll('#inkLoopCountPills .loop-count-btn').forEach((x) => x.classList.toggle('active', x === b));
        rebuildInkLoop();
      });
    });
    document.getElementById('inkLoopReturnStart')?.addEventListener('change', rebuildInkLoop);
    document.getElementById('inkLoopShuffle')?.addEventListener('change', rebuildInkLoop);
    document.getElementById('inkSavedSelect')?.addEventListener('change', rebuildInkLoop);
    document.getElementById('inkSavedClearBtn')?.addEventListener('click', () => {
      deleteSavedLoop('ink:57073');
      renderSavedLoopSelector('ink');
      rebuildInkLoop();
    });
    document.getElementById('inkLoopStartBtn')?.addEventListener('click', startInkAutoLoop);
    document.getElementById('inkLoopStopBtn')?.addEventListener('click', () => {
      inkLoop.stopRequested = true;
      inkLoopSetStatus('Stopping after current step...');
    });
  }

  window.onMintinSwapRouteEnter = function () {
    initSwapModule();
    updateSwapCta();
    refreshSwapBalances();
    renderSavedLoopSelector('metric');
    renderSavedLoopSelector('ink');
    if (swapState.subMode === 'metric-loop') loadMetricPools(metricLoop.chainId);
    if (swapState.subMode === 'ink-loop') loadInkStocksForLoop();
  };

  window.onMintinWalletChange = function () {
    if (!swapState.initialized) return;
    updateSwapCta();
    refreshSwapBalances();
    if (swapState.subMode === 'metric-loop') refreshMetricLoopBalance();
    if (swapState.subMode === 'ink-loop') refreshInkLoopBalance();
  };
})();
