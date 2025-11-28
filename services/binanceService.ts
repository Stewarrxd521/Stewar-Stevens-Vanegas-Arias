import { Coin, Order, ExchangeInfo } from '../types';

const BASE_URL = 'https://api.binance.com/api/v3';
const FUTURES_BASE_URL = 'https://fapi.binance.com/fapi/v1'; 
const WS_BASE_URL = 'wss://fstream.binance.com/ws';

export const getSymbolFromPair = (pair: string) => {
  if (!pair) return 'UNKNOWN';
  return pair.replace('USDT', '');
};

// Estimate max leverage based on public knowledge of Binance tiers
export const getPublicMaxLeverage = (symbol: string): number => {
  if (['BTCUSDT', 'ETHUSDT'].includes(symbol)) return 125;
  if (['BNBUSDT', 'ADAUSDT', 'XRPUSDT', 'SOLUSDT', 'DOTUSDT', 'MATICUSDT', 'AVAXUSDT', 'LINKUSDT', 'LTCUSDT', 'TRXUSDT', 'BCHUSDT'].includes(symbol)) return 75;
  if (['DOGEUSDT', 'SHIBUSDT', 'EOSUSDT', 'XLMUSDT', 'UNIUSDT', 'AAVEUSDT', 'FILUSDT'].includes(symbol)) return 50;
  return 20;
};

// --- CRYPTO UTILS FOR SIGNING (Browser Native) ---
const textEncoder = new TextEncoder();

async function hmacSha256(key: string, message: string): Promise<string> {
  const keyData = textEncoder.encode(key);
  const msgData = textEncoder.encode(message);

  const cryptoKey = await window.crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await window.crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    msgData
  );

  return Array.from(new Uint8Array(signature))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// --- DATA MAPPING ---
// Handles both REST (long keys) and WS (short keys) formats
const mapTickerToCoin = (ticker: any): Coin => {
  // 1. Resolve keys based on source (REST vs WS)
  const symbolRaw = ticker.symbol || ticker.s;
  const priceRaw = ticker.lastPrice || ticker.c;
  const changeRaw = ticker.priceChangePercent || ticker.P;
  const highRaw = ticker.highPrice || ticker.h;
  const lowRaw = ticker.lowPrice || ticker.l;
  // Use quote volume (USDT traded) for volume display/sorting
  const volumeRaw = ticker.quoteVolume || ticker.q; 

  // 2. Safety check
  if (!symbolRaw) {
      console.warn("Received malformed ticker data:", ticker);
      // Return a dummy object to prevent crash, filtered out later if needed
      return {
          id: 'error',
          pair: 'ERROR',
          symbol: 'ERR',
          name: 'Error',
          price: 0,
          change24h: 0,
          high24h: 0,
          low24h: 0,
          volume: '0',
          volumeQuote: 0
      };
  }

  const symbol = getSymbolFromPair(symbolRaw);
  const volumeVal = parseFloat(volumeRaw || '0'); 
  
  return {
    id: symbolRaw,
    pair: symbolRaw,
    symbol: symbol,
    name: symbol,
    price: parseFloat(priceRaw || '0'),
    change24h: parseFloat(changeRaw || '0'),
    high24h: parseFloat(highRaw || '0'),
    low24h: parseFloat(lowRaw || '0'),
    volumeQuote: volumeVal,
    volume: volumeVal > 1000000000 
      ? (volumeVal / 1000000000).toFixed(2) + 'B' 
      : (volumeVal / 1000000).toFixed(2) + 'M',
  };
};

// --- PUBLIC FETCHES ---

export const fetchInitialData = async (): Promise<Coin[]> => {
  // Directly fetch. If it fails (CORS/Network), IT WILL THROW.
  // The BotService will catch this and log the EXACT error.
  
  // FIX: Use FUTURES endpoint to only get symbols available for trading on Futures
  const response = await fetch(`${FUTURES_BASE_URL}/ticker/24hr`);
  
  if (!response.ok) {
      // Try to parse error message from Binance if possible
      let errorMsg = response.statusText;
      try {
          const errJson = await response.json();
          if (errJson.msg) errorMsg = errJson.msg;
      } catch (e) {}
      throw new Error(`API Error ${response.status}: ${errorMsg}`);
  }
  
  const data = await response.json();
  
  if (!Array.isArray(data)) {
      throw new Error("Invalid API response format");
  }
  
  return data
    .filter((item: any) => {
        const s = item.symbol || item.s;
        return s && s.endsWith('USDT') && 
        !['UP', 'DOWN', 'BULL', 'BEAR'].some(term => s.includes(term));
    })
    .map(mapTickerToCoin)
    .filter(c => c.id !== 'error');
};

export const fetchExchangeInfo = async (): Promise<ExchangeInfo> => {
  // Allow this to throw so we know if initialization failed
  // FIX: Use FUTURES endpoint for exchange info to get correct filters for Futures
  const response = await fetch(`${FUTURES_BASE_URL}/exchangeInfo`);
  if (!response.ok) throw new Error(`Exchange Info Error: ${response.statusText}`);
  const data = await response.json();
  
  const info: ExchangeInfo = {};
  
  data.symbols.forEach((s: any) => {
      // STRICT FILTERING: Only trade PERPETUAL contracts that are TRADING
      if (s.contractType !== 'PERPETUAL') return;
      if (s.status !== 'TRADING') return;
      if (!s.symbol.endsWith('USDT')) return;
      
      const lotSize = s.filters.find((f: any) => f.filterType === 'LOT_SIZE');
      const minNotional = s.filters.find((f: any) => f.filterType === 'MIN_NOTIONAL' || f.filterType === 'NOTIONAL');
      const priceFilter = s.filters.find((f: any) => f.filterType === 'PRICE_FILTER');

      info[s.symbol] = {
          minQty: lotSize ? parseFloat(lotSize.minQty) : 0,
          maxQty: lotSize ? parseFloat(lotSize.maxQty) : 0,
          stepSize: lotSize ? parseFloat(lotSize.stepSize) : 0,
          minNotional: minNotional ? parseFloat(minNotional.minNotional || minNotional.notional || '5') : 5,
          tickSize: priceFilter ? parseFloat(priceFilter.tickSize) : 0,
          maxLeverage: getPublicMaxLeverage(s.symbol)
      };
  });
  
  return info;
}

export const fetchLatestPrice = async (symbol: string): Promise<number | null> => {
    // Propagate errors to BotService for logging
    // FIX: Use Futures ticker for latest price to ensure accuracy for trading
    const res = await fetch(`${FUTURES_BASE_URL}/ticker/price?symbol=${symbol}`);
    if(!res.ok) throw new Error(`Price Error ${res.status}`);
    const data = await res.json();
    return parseFloat(data.price);
}

export const fetchOrderBook = async (symbol: string): Promise<{ bids: Order[], asks: Order[] }> => {
  try {
    const response = await fetch(`${FUTURES_BASE_URL}/depth?symbol=${symbol}&limit=10`);
    if (!response.ok) return { bids: [], asks: [] };
    const data = await response.json();

    const formatOrders = (orders: string[][], type: 'buy' | 'sell'): Order[] => {
      return orders.map(([priceStr, amountStr]) => {
        const price = parseFloat(priceStr);
        const amount = parseFloat(amountStr);
        return {
          price,
          amount,
          total: price * amount,
          type
        };
      });
    };

    return {
      bids: formatOrders(data.bids, 'buy'),
      asks: formatOrders(data.asks, 'sell').reverse()
    };
  } catch (error) {
    return { bids: [], asks: [] };
  }
};

export const fetchKlines = async (symbol: string, interval: string = '1h', limit: number = 1500): Promise<Coin['data']> => {
    // Allow throwing to indicate data failure to the bot
    // FIX: Use Futures klines
    let url = `${FUTURES_BASE_URL}/klines?symbol=${symbol}&interval=${interval}&limit=${Math.min(limit, 1500)}`;
    const res1 = await fetch(url);
    if (!res1.ok) throw new Error(`Klines Error ${res1.status}`);
    const data1 = await res1.json();

    let fullRawData = data1;
    
    // Pagination logic for > 1000 candles
    if (limit > 1000 && data1.length > 0) {
        const oldestTime = data1[0][0];
        const remaining = limit - 1000;
        const res2 = await fetch(`${FUTURES_BASE_URL}/klines?symbol=${symbol}&interval=${interval}&limit=${remaining}&endTime=${oldestTime - 1}`);
        if (res2.ok) {
            const data2 = await res2.json();
            fullRawData = [...data2, ...data1];
        }
    }

    return fullRawData.map((item: any[]) => ({
      timestamp: item[0],
      time: new Date(item[0]).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      open: parseFloat(item[1]),
      high: parseFloat(item[2]),
      low: parseFloat(item[3]),
      close: parseFloat(item[4]),
    }));
};

// --- AUTHENTICATED ORDERS (REAL TRADING) ---

export const placeSignedOrder = async (
    apiKey: string, 
    apiSecret: string, 
    params: Record<string, any>
): Promise<any> => {
    if (!apiKey || !apiSecret) throw new Error("Missing API Credentials");

    const endpoint = '/order'; 
    const timestamp = Date.now();
    
    // 1. Build Query String
    const queryParams = new URLSearchParams({
        ...params,
        timestamp: timestamp.toString()
    });
    const queryString = queryParams.toString();

    // 2. Sign
    const signature = await hmacSha256(apiSecret, queryString);
    
    // 3. Send
    // Note: Futures API is usually fapi.binance.com
    const url = `${FUTURES_BASE_URL}${endpoint}?${queryString}&signature=${signature}`;
    
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'X-MBX-APIKEY': apiKey,
                'Content-Type': 'application/x-www-form-urlencoded'
            }
        });

        const result = await response.json();
        
        if (!response.ok) {
            throw new Error(`Binance API Error: ${result.msg || result.code}`);
        }
        
        return result;
    } catch (error: any) {
        throw new Error(error.message || "Network request failed");
    }
};

export const fetchAccountBalance = async (apiKey: string, apiSecret: string): Promise<number> => {
  if (!apiKey || !apiSecret) throw new Error("Missing API Credentials");

  const timestamp = Date.now();
  const queryParams = new URLSearchParams({ timestamp: timestamp.toString() });
  const queryString = queryParams.toString();
  const signature = await hmacSha256(apiSecret, queryString);
  
  // Use V2 balance endpoint for Futures to get accurate wallet balance
  const url = `https://fapi.binance.com/fapi/v2/balance?${queryString}&signature=${signature}`;
  
  const response = await fetch(url, {
      method: 'GET',
      headers: {
          'X-MBX-APIKEY': apiKey
      }
  });

  if (!response.ok) {
      throw new Error(`Balance Check Failed: ${response.statusText}`);
  }

  const data = await response.json();
  if (!Array.isArray(data)) return 0;

  const usdt = data.find((a: any) => a.asset === 'USDT');
  // availableBalance is the amount available for new positions
  return usdt ? parseFloat(usdt.availableBalance) : 0;
};

export const subscribeToTicker = (onUpdate: (updatedCoins: Map<string, Coin>) => void) => {
  const ws = new WebSocket(`${WS_BASE_URL}/!ticker@arr`);

  ws.onmessage = (event) => {
    try {
        const data = JSON.parse(event.data);
        const updates = new Map<string, Coin>();

        if (Array.isArray(data)) {
            data.forEach((ticker: any) => {
                // Ensure ticker has required fields before processing
                if (ticker.s && ticker.s.endsWith('USDT')) {
                    updates.set(ticker.s, mapTickerToCoin(ticker));
                }
            });
            
            if (updates.size > 0) {
                onUpdate(updates);
            }
        }
    } catch (e) {
        console.error("WS Parse Error", e);
    }
  };

  return ws;
};
