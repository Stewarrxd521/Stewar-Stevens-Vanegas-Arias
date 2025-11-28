import { Coin, Order } from './types';

const generateChartData = (startPrice: number, volatility: number) => {
  let currentPrice = startPrice;
  const now = Date.now();
  return Array.from({ length: 24 }, (_, i) => {
    // Generate OHLC data
    const open = currentPrice;
    const change = (Math.random() * volatility - volatility / 2);
    const close = open * (1 + change);
    const high = Math.max(open, close) * (1 + Math.random() * (volatility / 2));
    const low = Math.min(open, close) * (1 - Math.random() * (volatility / 2));
    
    currentPrice = close;

    return {
      time: `${i}:00`,
      timestamp: now - ((23 - i) * 3600 * 1000),
      open,
      high,
      low,
      close,
    };
  });
};

export const MOCK_COINS: Coin[] = [
  {
    id: 'bitcoin',
    symbol: 'BTC',
    pair: 'BTCUSDT',
    name: 'Bitcoin',
    price: 64230.50,
    change24h: 2.45,
    volume: '34.2B',
    volumeQuote: 34200000000,
    high24h: 65100,
    low24h: 63200,
    data: generateChartData(64000, 0.02),
  },
  {
    id: 'ethereum',
    symbol: 'ETH',
    pair: 'ETHUSDT',
    name: 'Ethereum',
    price: 3450.12,
    change24h: -1.20,
    volume: '15.8B',
    volumeQuote: 15800000000,
    high24h: 3550,
    low24h: 3400,
    data: generateChartData(3500, 0.03),
  },
  {
    id: 'solana',
    symbol: 'SOL',
    pair: 'SOLUSDT',
    name: 'Solana',
    price: 145.60,
    change24h: 5.67,
    volume: '4.2B',
    volumeQuote: 4200000000,
    high24h: 150,
    low24h: 138,
    data: generateChartData(140, 0.05),
  },
  {
    id: 'binancecoin',
    symbol: 'BNB',
    pair: 'BNBUSDT',
    name: 'BNB',
    price: 590.20,
    change24h: 0.8,
    volume: '1.2B',
    volumeQuote: 1200000000,
    high24h: 595,
    low24h: 585,
    data: generateChartData(590, 0.01),
  },
  {
    id: 'ripple',
    symbol: 'XRP',
    pair: 'XRPUSDT',
    name: 'Ripple',
    price: 0.62,
    change24h: -0.4,
    volume: '900M',
    volumeQuote: 900000000,
    high24h: 0.64,
    low24h: 0.61,
    data: generateChartData(0.62, 0.04),
  },
];

export const MOCK_ORDERS: Order[] = [
  { price: 64235.5, amount: 0.045, total: 2890.5, type: 'sell' },
  { price: 64234.0, amount: 0.120, total: 7708.0, type: 'sell' },
  { price: 64232.5, amount: 0.010, total: 642.3, type: 'sell' },
  { price: 64231.0, amount: 0.500, total: 32115.5, type: 'sell' },
  { price: 64230.5, amount: 0.005, total: 321.1, type: 'sell' },
  // Current Price Line
  { price: 64229.0, amount: 0.200, total: 12845.8, type: 'buy' },
  { price: 64228.5, amount: 0.150, total: 9634.2, type: 'buy' },
  { price: 64225.0, amount: 0.800, total: 51380.0, type: 'buy' },
  { price: 64220.0, amount: 0.050, total: 3211.0, type: 'buy' },
  { price: 64215.5, amount: 1.200, total: 77058.6, type: 'buy' },
];