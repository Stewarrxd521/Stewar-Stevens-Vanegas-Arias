

export interface Coin {
  id: string;
  symbol: string; // e.g., "BTC"
  pair: string;   // e.g., "BTCUSDT"
  name: string;
  price: number;
  change24h: number;
  volume: string;
  volumeQuote: number; // Numeric volume for sorting
  high24h: number;
  low24h: number;
  data?: { 
    time: string; 
    timestamp: number; 
    open: number; 
    high: number; 
    low: number; 
    close: number; 
  }[];
}

export interface UserWallet {
  totalBalanceBTC: number;
  totalBalanceUSD: number;
  assets: Asset[];
}

export interface Asset {
  symbol: string;
  amount: number;
  valueUSD: number;
}

export enum Tab {
  HOME = 'HOME',
  MARKETS = 'MARKETS',
  TRADE = 'TRADE',
  FUTURES = 'FUTURES',
  WALLET = 'WALLET',
  BOT = 'BOT',
}

export interface Order {
  price: number;
  amount: number;
  total: number;
  type: 'buy' | 'sell';
}

// --- BOT TYPES & CONFIG ---

export interface BotConfig {
  mode: 'SIMULATION' | 'REAL';
  apiKey?: string;
  apiSecret?: string;
  maxConcurrentTrades: number;
  profitTarget: number; // $ USD
  autoAdjustMargin: boolean; // New: Allow opening with reduced size if margin is low
}

export type TradeState = 'PENDING_OPEN' | 'OPEN' | 'TRAILING' | 'PENDING_CLOSE' | 'CLOSED';

export interface TradeInfo {
  symbol: string;
  trade_type: 'LONG' | 'SHORT';
  entry_price: number;
  entry_time: number;
  current_tp: number;
  current_sl: number;
  quantity: number;
  
  // Dynamic Tracking
  state: TradeState;
  last_update: number;
  bars_held: number;
  highest_price: number;
  lowest_price: number;
  
  // Live PnL Tracking
  current_pnl?: number; // Net PnL (including est. fees)
  current_roi?: number;

  // Recovery System
  is_recovery_mode: boolean;
  original_entry_price: number;
  original_exit_price: number;
  recovery_attempts: number;
  max_recovery_attempts: number;
  recovery_reason: string;
  parentId?: string; // Link to parent for UI grouping

  // Progressive scaling (5%, 10%, 15%, 20%, 25%)
  scale_in_level: number;
}

export interface BotLog {
  id: string;
  timestamp: number;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export interface BotStats {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  totalPnL: number;
  activePositions: number;
  
  balance: number; // Realized Wallet Balance
  equity: number; // Balance + Unrealized PnL
  unrealizedPnL: number; // Sum of current active PnL
  
  isInverted: boolean;
  
  // Profit Target & Cooldown
  dailyStartBalance: number;
  currentTarget: number;
  cooldownUntil: number | null; // Timestamp if in cooldown
  
  // Racha
  consecutiveWins: number;
  consecutiveLosses: number;
}

// Exchange Info for Filters
export interface SymbolFilter {
  minQty: number;
  maxQty: number;
  stepSize: number;
  minNotional: number;
  tickSize: number;
  maxLeverage: number; // Auto-determined
}

export interface ExchangeInfo {
  [symbol: string]: SymbolFilter;
}

export interface CompletedTrade {
    symbol: string;
    type: 'LONG' | 'SHORT';
    entry_time: number;
    exit_time: number;
    entry_price: number;
    exit_price: number;
    quantity: number;
    roi: number;
    result: number; // Net PnL
    fees: number;
    reason: string;
    bars_held: number;
    is_recovery: boolean;
    leverage: number;
}
