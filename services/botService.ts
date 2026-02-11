

import { BotLog, BotStats, BotConfig, ExchangeInfo, TradeInfo, TradeState, CompletedTrade, SymbolFilter } from '../types';
import { calculateEMA } from './indicatorService';
import { fetchKlines, fetchExchangeInfo, fetchInitialData, fetchLatestPrice, placeSignedOrder, fetchAccountBalance } from './binanceService';

const EMA_PERIOD = 20;
const EMA_PERIOD_BTC = 200; 
const FEE_RATE = 0.0005; // 0.05% per trade
const ROI_CRITICAL_LOSS = -4.0;
const ROI_RECOVERY_TARGET_FINAL = 0.5;
const RECOVERY_POSITION_SIZE_MULTIPLIER = 0.6;
const MAX_RECOVERY_ATTEMPTS = 2;
const MAX_DAILY_LOSS = -100.0;
const RECOVERY_MODE_ENABLED = true;
const STREAK_THRESHOLD = 3; // 3 consecutive losses to invert
const SCALE_IN_ROI_STEP = 5;
const MAX_SCALE_IN_LEVEL = 5;

class TradeStateManager {
    private trades: Map<string, TradeInfo> = new Map();
    private closing: Set<string> = new Set();

    addTrade(symbol: string, trade: TradeInfo): boolean {
        if (this.trades.has(symbol)) return false;
        this.trades.set(symbol, trade);
        return true;
    }

    getTrade(symbol: string): TradeInfo | undefined {
        return this.trades.get(symbol);
    }

    markClosing(symbol: string): boolean {
        if (this.closing.has(symbol)) return false;
        this.closing.add(symbol);
        const trade = this.trades.get(symbol);
        if (trade) trade.state = 'PENDING_CLOSE';
        return true;
    }

    unmarkClosing(symbol: string) {
        this.closing.delete(symbol);
    }

    isClosing(symbol: string): boolean {
        return this.closing.has(symbol);
    }

    getAllActiveSymbols(): string[] {
        return Array.from(this.trades.keys());
    }

    // New: Checks if a base symbol has ANY active trade (Parent or Recovery)
    isSymbolLocked(baseSymbol: string): boolean {
        const keys = Array.from(this.trades.keys());
        // Check exact match (Parent) or StartsWith + _REC (Recovery)
        return keys.some(k => k === baseSymbol || k === `${baseSymbol}_REC` || k.startsWith(`${baseSymbol}_`));
    }

    cleanupSymbol(symbol: string) {
        this.closing.delete(symbol);
        this.trades.delete(symbol);
    }

    removeTrade(symbol: string) {
        this.trades.delete(symbol);
    }

    updateTpSl(symbol: string, tp: number, sl: number, reason: string) {
        const trade = this.trades.get(symbol);
        if (!trade) return;
        trade.current_tp = tp;
        trade.current_sl = sl;
    }
}

class ProfitTargetManager {
    public currentTarget: number;
    public baseAmount: number;
    public waitHours: number;
    public targetHistory: any[] = [];

    constructor(baseAmount: number, waitHours: number) {
        this.baseAmount = baseAmount;
        this.waitHours = waitHours;
        this.currentTarget = baseAmount;
    }

    setNextTarget() {
        this.targetHistory.push({ target: this.currentTarget, timestamp: Date.now() });
        this.currentTarget += this.baseAmount;
    }
}

class OrderExecutor {
    private bot: BotService;

    constructor(bot: BotService) {
        this.bot = bot;
    }

    async submitCommand(command: { command: string, symbol: string, data: any }) {
        if (command.command === 'OPEN_POSITION') {
            await this.openPosition(command.symbol, command.data);
        } else if (command.command === 'CLOSE_POSITION') {
            await this.closePosition(command.symbol, command.data);
        }
    }

    private async openPosition(symbol: string, data: any) {
        const trade = this.bot.stateManager.getTrade(symbol);
        if (!trade) return;

        if (this.bot.getConfig().mode === 'REAL') {
            try {
                this.bot.log(`📡 Sending REAL Order: ${data.side} ${symbol} (Qty: ${data.quantity})...`, 'info');
                
                await placeSignedOrder(
                    this.bot.getConfig().apiKey || '',
                    this.bot.getConfig().apiSecret || '',
                    {
                        symbol: trade.symbol, // Ensure we use the clean symbol
                        side: data.side === 'LONG' ? 'BUY' : 'SELL',
                        type: 'MARKET',
                        quantity: data.quantity
                    }
                );
                
                trade.state = 'OPEN';
                this.bot.log(`✅ REAL Position Opened: ${symbol} @ Market`, 'success');
            } catch (error: any) {
                this.bot.log(`❌ FAILED REAL ORDER ${symbol}: ${error.message}`, 'error');
                this.bot.stateManager.removeTrade(symbol);
            }
        } else {
            trade.state = 'OPEN';
            this.bot.log(`✅ SIM Position Opened: ${data.side} ${symbol} @ ${trade.entry_price}`, 'success');
        }
    }

    private async closePosition(symbol: string, data: any) {
        const trade = this.bot.stateManager.getTrade(symbol);
        if (!trade) {
            this.bot.stateManager.unmarkClosing(symbol);
            return;
        }

        const tradeableSymbol = trade.symbol;
        let exitPrice = trade.entry_price;

        if (this.bot.getConfig().mode === 'REAL') {
            try {
                this.bot.log(`📡 Sending REAL Close: ${symbol}...`, 'info');
                const closeSide = trade.trade_type === 'LONG' ? 'SELL' : 'BUY';
                
                await placeSignedOrder(
                    this.bot.getConfig().apiKey || '',
                    this.bot.getConfig().apiSecret || '',
                    {
                        symbol: tradeableSymbol,
                        side: closeSide,
                        type: 'MARKET',
                        quantity: trade.quantity,
                        reduceOnly: 'true'
                    }
                );
                const realPrice = await fetchLatestPrice(tradeableSymbol);
                if (realPrice) exitPrice = realPrice;
                
            } catch (error: any) {
                this.bot.log(`❌ FAILED REAL CLOSE ${symbol}: ${error.message}`, 'error');
                this.bot.stateManager.unmarkClosing(symbol);
                return;
            }
        } else {
            const realPrice = await fetchLatestPrice(tradeableSymbol); 
            if (realPrice) exitPrice = realPrice;
        }

        this.recordClosedPosition(symbol, trade, exitPrice, data.reason);
    }

    public recordClosedPosition(symbol: string, trade: TradeInfo, exitPrice: number, reason: string) {
        const isLong = trade.trade_type === 'LONG';
        let grossPnl = 0;
        let roi = 0;

        if (isLong) {
            grossPnl = (exitPrice - trade.entry_price) * trade.quantity;
            roi = ((exitPrice - trade.entry_price) / trade.entry_price) * 100;
        } else {
            grossPnl = (trade.entry_price - exitPrice) * trade.quantity;
            roi = ((trade.entry_price - exitPrice) / trade.entry_price) * 100;
        }

        // Calculate Fees: Entry + Exit
        const entryFee = trade.entry_price * trade.quantity * FEE_RATE;
        const exitFee = exitPrice * trade.quantity * FEE_RATE;
        const totalFees = entryFee + exitFee;
        
        const netResult = grossPnl - totalFees;
        
        if (this.bot.getConfig().mode === 'SIMULATION') {
            this.bot.balance += netResult;
        } else {
            // In REAL mode, update balance immediately for UI feedback
            // while we wait for the official sync
            this.bot.balance += netResult; 
            this.bot.syncBalance(); // Trigger an official balance fetch
        }

        const completedTrade: CompletedTrade = {
            symbol,
            type: trade.trade_type,
            entry_time: trade.entry_time,
            exit_time: Date.now(),
            entry_price: trade.entry_price,
            exit_price: exitPrice,
            quantity: trade.quantity,
            roi,
            result: netResult,
            fees: totalFees,
            reason,
            bars_held: trade.bars_held,
            is_recovery: trade.is_recovery_mode,
            leverage: this.bot.getFilters(symbol).maxLeverage
        };

        this.bot.completedTrades.push(completedTrade);
        this.bot.updateConsecutiveStreaks(netResult);

        this.bot.log(`${netResult > 0 ? '✅' : '❌'} Closed ${symbol}: ${reason} ($${netResult.toFixed(2)})`, netResult > 0 ? 'success' : 'error');

        this.bot.stateManager.cleanupSymbol(symbol);
    }
}

export class BotService {
    public stateManager: TradeStateManager;
    public orderExecutor: OrderExecutor;
    public profitTargetManager: ProfitTargetManager;
    
    private config: BotConfig;
    public balance: number = 1000;
    public totalUnrealizedPnL: number = 0; // New: Track sum of active PnL
    
    public dailyStartBalance: number = 1000;
    
    public completedTrades: CompletedTrade[] = [];
    public consecutiveWins: number = 0;
    public consecutiveLosses: number = 0;
    
    private isRunning: boolean = false;
    private isInverted: boolean = false;
    private monitoredSymbols: string[] = [];
    private exchangeInfo: ExchangeInfo = {};
    
    private logs: BotLog[] = [];
    private cooldownUntil: number | null = null;
    
    private onUpdate: (stats: BotStats, positions: TradeInfo[], logs: BotLog[], history: CompletedTrade[]) => void;

    private strategyInterval: any;
    private monitorInterval: any;
    private roiInterval: any;
    private btcInterval: any;
    private balanceInterval: any; // New: Sync real balance

    // Action Timestamp to prevent race conditions (Normal Open vs Recovery)
    public lastActionTime: number = 0; 

    constructor(config: BotConfig, onUpdate: any) {
        this.config = config;
        this.onUpdate = onUpdate;
        
        this.stateManager = new TradeStateManager();
        this.orderExecutor = new OrderExecutor(this);
        this.profitTargetManager = new ProfitTargetManager(config.profitTarget, 4.0);
    }

    public getConfig() {
        return this.config;
    }

    public updateConfig(cfg: BotConfig) {
        this.config = cfg;
        this.profitTargetManager.currentTarget = cfg.profitTarget;
    }

    public async start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.log(`🤖 Bot Started [${this.config.mode}]`, "info");
        
        try {
            this.exchangeInfo = await fetchExchangeInfo();
            const symbolCount = Object.keys(this.exchangeInfo).length;
            this.log(`Exchange Info Loaded (${symbolCount} symbols)`, "success");
        } catch(e: any) {
            this.log(`Failed Exchange Info: ${e.message}`, "error");
        }

        await this.updateMonitoredSymbols();
        await this.syncBalance();
        
        this.btcInterval = setInterval(() => this.checkBTCTrend(), 180 * 1000);
        this.strategyInterval = setInterval(() => this.strategyLoop(), 5000);
        this.monitorInterval = setInterval(() => this.monitorPositions(), 1000);
        this.roiInterval = setInterval(() => this.monitorGlobalROI(), 5000);
        
        // Sync balance more often in REAL mode
        if (this.config.mode === 'REAL') {
            this.balanceInterval = setInterval(() => this.syncBalance(), 30000);
        }

        this.checkBTCTrend();
    }

    public stop() {
        this.isRunning = false;
        clearInterval(this.btcInterval);
        clearInterval(this.strategyInterval);
        clearInterval(this.monitorInterval);
        clearInterval(this.roiInterval);
        clearInterval(this.balanceInterval);
        this.log("🛑 Bot Stopped", "warning");
        this.broadcast();
    }

    public async syncBalance() {
        if (this.config.mode === 'REAL' && this.config.apiKey && this.config.apiSecret) {
            try {
                const b = await fetchAccountBalance(this.config.apiKey, this.config.apiSecret);
                if (b > 0) this.balance = b;
            } catch (e: any) {
                // Silent fail to avoid log spam, user will see error on trade attempt
            }
        }
    }

    private async checkBTCTrend() {
        try {
            const klines = await fetchKlines('BTCUSDT', '5m', 1500); 
            if (klines.length < EMA_PERIOD_BTC + 5) {
                this.log("⚠️ Not enough BTC data for trend check", "warning");
                return;
            }

            const haData = this.calculateHeikinAshi(klines);
            
            const emaHigh = calculateEMA(haData.map(d => d.high), EMA_PERIOD_BTC);
            const emaLow = calculateEMA(haData.map(d => d.low), EMA_PERIOD_BTC);

            const last = haData[haData.length - 1]; 
            const idx = haData.length - 2;
            const eH = emaHigh[idx];
            const eL = emaLow[idx];

            if (!eH || !eL) return;

            const emaAvg = (eH + eL) / 2;
            const currentPrice = await fetchLatestPrice('BTCUSDT') || last.close;

            const aboveEma = currentPrice > emaAvg;
            const prevInversion = this.isInverted;

            if (aboveEma) {
                this.isInverted = false; // Normal
            } else {
                this.isInverted = true; // Inverted
            }

            if (this.isInverted !== prevInversion) {
                this.log(`🔄 BTC Trend Change: ${this.isInverted ? 'INVERTED (Bearish)' : 'NORMAL (Bullish)'}`, "warning");
            }
        } catch (e: any) {
            this.log(`BTC Trend Error: ${e.message}`, 'error');
        }
    }

    private async strategyLoop() {
        if (this.cooldownUntil && Date.now() < this.cooldownUntil) return;
        if (this.cooldownUntil && Date.now() >= this.cooldownUntil) {
            this.cooldownUntil = null;
            this.log("✅ Cooldown Finished", "success");
        }

        // Global Rate Limiter: Wait if an action happened recently (e.g. Recovery trigger)
        if (Date.now() - this.lastActionTime < 2000) return;

        const activeCount = this.stateManager.getAllActiveSymbols().length;
        if (activeCount >= this.config.maxConcurrentTrades) return;

        if (this.monitoredSymbols.length === 0) {
            await this.updateMonitoredSymbols();
        }

        for (const symbol of this.monitoredSymbols) {
            if (!this.isRunning) break;
            
            // STRICT LOCK: Do not analyze or open new trade if symbol is already locked (Parent or Rec)
            if (this.stateManager.isSymbolLocked(symbol)) continue;

            if (this.stateManager.getAllActiveSymbols().length >= this.config.maxConcurrentTrades) break;

            await this.analyzeSymbol(symbol);
        }
        this.broadcast();
    }

    private async analyzeSymbol(symbol: string) {
        // Double check lock before spending API resources
        if (this.stateManager.isSymbolLocked(symbol)) return;

        try {
            const klines = await fetchKlines(symbol, '1m', 1500);
            
            if (klines.length < EMA_PERIOD + 5) return;

            const haData = this.calculateHeikinAshi(klines);
            const emaHigh = calculateEMA(haData.map(d => d.high), EMA_PERIOD);
            const emaLow = calculateEMA(haData.map(d => d.low), EMA_PERIOD);

            const currentBar = haData[haData.length - 1]; 
            
            const eH = emaHigh[haData.length - 1];
            const eL = emaLow[haData.length - 1];
            if (!eH || !eL) return;

            let signalType: 'LONG' | 'SHORT' | null = null;

            if (currentBar.open > eH && currentBar.low > eH) {
                signalType = this.isInverted ? 'LONG' : 'SHORT';
            } else if (currentBar.open < eL && currentBar.high < eL) {
                signalType = this.isInverted ? 'SHORT' : 'LONG';
            }

            if (signalType) {
                const currentPrice = await fetchLatestPrice(symbol) || currentBar.close;
                let tp, sl;
                if (signalType === 'LONG') {
                    tp = currentPrice * 1.015;
                    sl = currentPrice * 0.99;
                } else {
                    tp = currentPrice * 0.985;
                    sl = currentPrice * 1.01;
                }

                this.openTrade(symbol, signalType, currentPrice, tp, sl);
            }
        } catch(e: any) {
            if(e.message.includes('Fetch failed') || e.message.includes('403') || e.message.includes('429')) {
                this.log(`Analysis Error ${symbol}: ${e.message}`, 'error');
            }
        }
    }

    private async openTrade(symbol: string, type: 'LONG' | 'SHORT', price: number, tp: number, sl: number) {
        // FINAL LOCK CHECK
        if (this.stateManager.isSymbolLocked(symbol)) return;
        
        // RATE LIMIT CHECK
        if (Date.now() - this.lastActionTime < 2000) return;

        // --- CREDENTIAL CHECK START ---
        if (this.config.mode === 'REAL' && (!this.config.apiKey || !this.config.apiSecret)) {
            const lastLog = this.logs[0];
            if (!lastLog || !lastLog.message.includes('Missing API Credentials')) {
                this.log(`⚠️ Cannot Open Trade ${symbol}: Missing API Credentials`, 'error');
            }
            return;
        }
        
        const filters = this.getFilters(symbol);
        
        // Calculate Quantity
        const minNotional = filters.minNotional || 5;
        let quantity = (minNotional * 1.2 / price) * 2;
        quantity = Math.max(quantity, filters.minQty);
        
        // CHECK MARGIN FOR REAL TRADING
        if (this.config.mode === 'REAL' && this.config.autoAdjustMargin) {
            try {
                // Update balance before check
                await this.syncBalance();
                
                const maxLeverage = filters.maxLeverage || 20;
                // Safe margin check: 90% of Buying Power
                const maxBuyingPower = this.balance * maxLeverage * 0.90; 
                const tradeCost = quantity * price;
                
                if (tradeCost > maxBuyingPower) {
                    const oldQty = quantity;
                    quantity = maxBuyingPower / price;
                    this.log(`⚠️ Low Margin: Reduced ${symbol} Qty ${oldQty.toFixed(2)} -> ${quantity.toFixed(2)}`, 'warning');
                }
            } catch (e) {
                this.log(`Margin Check Failed: ${symbol}`, 'error');
                return;
            }
        }

        if (filters.stepSize > 0) {
            const precision = Math.max(0, Math.ceil(Math.abs(Math.log10(filters.stepSize))));
            const steps = Math.floor(quantity / filters.stepSize);
            quantity = steps * filters.stepSize;
            quantity = parseFloat(quantity.toFixed(precision));
        }

        if (quantity * price < (filters.minNotional || 5)) {
             this.log(`⚠️ Skipped ${symbol}: Size $${(quantity*price).toFixed(2)} < Min Notional $${filters.minNotional}`, 'warning');
             return;
        }

        const trade: TradeInfo = {
            symbol,
            trade_type: type,
            entry_price: price,
            entry_time: Date.now(),
            current_tp: tp,
            current_sl: sl,
            quantity,
            state: 'PENDING_OPEN',
            last_update: Date.now(),
            bars_held: 0,
            highest_price: price,
            lowest_price: price,
            is_recovery_mode: false,
            original_entry_price: 0,
            original_exit_price: 0,
            recovery_attempts: 0,
            max_recovery_attempts: 2,
            recovery_reason: '',
            current_pnl: 0, 
            current_roi: 0,
            scale_in_level: 0 
        };

        if (this.stateManager.addTrade(symbol, trade)) {
            this.lastActionTime = Date.now(); // SET TIMESTAMP
            this.orderExecutor.submitCommand({ command: 'OPEN_POSITION', symbol, data: { side: type, quantity, tp, sl } });
        }
    }

    private async applyScaleIn(trade: TradeInfo, currentPrice: number, roi: number): Promise<void> {
        if (trade.is_recovery_mode) return;
        if (trade.scale_in_level >= MAX_SCALE_IN_LEVEL) return;

        const nextLevel = trade.scale_in_level + 1;
        const requiredRoi = nextLevel * SCALE_IN_ROI_STEP;
        if (roi < requiredRoi) return;

        const filters = this.getFilters(trade.symbol);
        let additionalQty = trade.quantity;

        if (this.config.autoAdjustMargin) {
            try {
                await this.syncBalance();
                const maxLeverage = filters.maxLeverage || 20;
                const maxBuyingPower = this.balance * maxLeverage * 0.90;
                const additionalCost = additionalQty * currentPrice;
                if (additionalCost > maxBuyingPower) {
                    additionalQty = maxBuyingPower / currentPrice;
                }
            } catch (e) {
                this.log(`Scale-In Margin Check Failed: ${trade.symbol}`, 'error');
                return;
            }
        }

        if (filters.stepSize > 0) {
            const precision = Math.max(0, Math.ceil(Math.abs(Math.log10(filters.stepSize))));
            const steps = Math.floor(additionalQty / filters.stepSize);
            additionalQty = parseFloat((steps * filters.stepSize).toFixed(precision));
        }

        additionalQty = Math.max(additionalQty, filters.minQty);

        if (additionalQty * currentPrice < (filters.minNotional || 5)) {
            this.log(`⚠️ Scale-In skipped ${trade.symbol}: Size $${(additionalQty * currentPrice).toFixed(2)} < Min Notional`, 'warning');
            return;
        }

        if (this.config.mode === 'REAL') {
            try {
                this.log(`📡 Sending REAL Scale-In: ${trade.trade_type} ${trade.symbol} (Qty: ${additionalQty})`, 'info');
                await placeSignedOrder(
                    this.config.apiKey || '',
                    this.config.apiSecret || '',
                    {
                        symbol: trade.symbol,
                        side: trade.trade_type === 'LONG' ? 'BUY' : 'SELL',
                        type: 'MARKET',
                        quantity: additionalQty
                    }
                );
            } catch (error: any) {
                this.log(`❌ FAILED REAL SCALE-IN ${trade.symbol}: ${error.message}`, 'error');
                return;
            }
        }

        const prevQty = trade.quantity;
        const totalQty = prevQty + additionalQty;
        const weightedEntry = ((trade.entry_price * prevQty) + (currentPrice * additionalQty)) / totalQty;

        trade.entry_price = weightedEntry;
        trade.quantity = totalQty;
        trade.scale_in_level = nextLevel;

        if (trade.trade_type === 'LONG') {
            trade.highest_price = Math.max(trade.highest_price, currentPrice);
        } else {
            trade.lowest_price = Math.min(trade.lowest_price, currentPrice);
        }

        this.lastActionTime = Date.now();
        this.log(`🚀 Scale-In ${trade.symbol}: Nivel ${requiredRoi}% ejecutado. Nuevo promedio ${weightedEntry.toFixed(6)} | Qty ${totalQty.toFixed(6)}`, 'success');
    }

    private async monitorPositions() {
        if (this.cooldownUntil) return;

        // Rate Limit: If action recently taken, skip monitoring cycle to avoid race
        if (Date.now() - this.lastActionTime < 1000) return;

        let cycleUnrealizedPnL = 0; // Temp accumulator for this cycle

        const symbols = this.stateManager.getAllActiveSymbols();
        for (const symbol of symbols) {
            if (this.stateManager.isClosing(symbol)) continue;

            const trade = this.stateManager.getTrade(symbol);
            if (!trade || trade.state === 'PENDING_OPEN') continue;

            const currentPrice = await fetchLatestPrice(trade.symbol);
            if (!currentPrice) continue;

            if (trade.trade_type === 'LONG') trade.highest_price = Math.max(trade.highest_price, currentPrice);
            else trade.lowest_price = Math.min(trade.lowest_price, currentPrice);

            let roi = 0;
            let grossPnl = 0;
            const openCost = trade.entry_price * trade.quantity;
            
            // Calculate Estimate Fees (Entry + Exit if closed now)
            const estFee = (openCost * FEE_RATE) + (currentPrice * trade.quantity * FEE_RATE);

            if (trade.trade_type === 'LONG') {
                grossPnl = (currentPrice - trade.entry_price) * trade.quantity;
            } else {
                grossPnl = (trade.entry_price - currentPrice) * trade.quantity;
            }
            
            const netPnl = grossPnl - estFee;
            roi = (netPnl / openCost) * 100 * this.getFilters(trade.symbol).maxLeverage;
            
            // UPDATE LIVE STATS
            trade.current_pnl = netPnl;
            trade.current_roi = roi;
            
            cycleUnrealizedPnL += netPnl; // Add to global accumulator

            await this.applyScaleIn(trade, currentPrice, roi);

            if (RECOVERY_MODE_ENABLED && !trade.is_recovery_mode && roi < ROI_CRITICAL_LOSS && trade.recovery_attempts < trade.max_recovery_attempts) {
                const hasChild = Array.from(this.stateManager['trades'].values()).some(t => t.parentId === symbol);
                if (!hasChild) {
                    this.triggerRecovery(trade, currentPrice, `ROI ${roi.toFixed(2)}% < ${ROI_CRITICAL_LOSS}%`);
                }
            }

            if (trade.is_recovery_mode && trade.parentId) {
                const parent = this.stateManager.getTrade(trade.parentId);
                if (parent) {
                    const pnlParent = parent.current_pnl || 0;
                    const pnlChild = trade.current_pnl || 0;
                    
                    const totalInvest = (parent.entry_price * parent.quantity) + (trade.entry_price * trade.quantity);
                    const combinedRoi = ((pnlParent + pnlChild) / totalInvest) * 100 * this.getFilters(trade.symbol).maxLeverage;

                    if (combinedRoi >= ROI_RECOVERY_TARGET_FINAL) {
                        this.close(parent.symbol, 'Recovery Parent Exit');
                        this.close(symbol, 'Recovery Child Exit');
                    }
                }
            }

            if (!trade.is_recovery_mode) { 
                if (trade.trade_type === 'LONG') {
                    if (currentPrice >= trade.current_tp) this.close(symbol, 'TP Hit');
                    else if (currentPrice <= trade.current_sl) this.close(symbol, 'SL Hit');
                } else {
                    if (currentPrice <= trade.current_tp) this.close(symbol, 'TP Hit');
                    else if (currentPrice >= trade.current_sl) this.close(symbol, 'SL Hit');
                }
            }
        }
        
        this.totalUnrealizedPnL = cycleUnrealizedPnL;
        this.broadcast();
    }

    private triggerRecovery(parent: TradeInfo, price: number, reason: string) {
        // RATE LIMIT CHECK
        if (Date.now() - this.lastActionTime < 2000) return;

        parent.recovery_attempts++;
        const type = parent.trade_type === 'LONG' ? 'SHORT' : 'LONG';
        const quantity = parent.quantity * RECOVERY_POSITION_SIZE_MULTIPLIER;
        
        const filters = this.getFilters(parent.symbol);
        let finalQty = quantity;
        if (filters.stepSize > 0) {
            const precision = Math.max(0, Math.ceil(Math.abs(Math.log10(filters.stepSize))));
            const steps = Math.floor(quantity / filters.stepSize);
            finalQty = parseFloat((steps * filters.stepSize).toFixed(precision));
        }
        finalQty = Math.max(finalQty, filters.minQty);

        let tp, sl;
        if (type === 'LONG') { tp = price * 1.025; sl = price * 0.985; }
        else { tp = price * 0.975; sl = price * 1.015; }

        const recoveryTrade: TradeInfo = {
            symbol: parent.symbol,
            trade_type: type,
            entry_price: price,
            entry_time: Date.now(),
            current_tp: tp,
            current_sl: sl,
            quantity: finalQty,
            state: 'PENDING_OPEN',
            last_update: Date.now(),
            bars_held: 0,
            highest_price: price,
            lowest_price: price,
            is_recovery_mode: true,
            original_entry_price: parent.entry_price,
            original_exit_price: 0,
            recovery_attempts: 0,
            max_recovery_attempts: 2,
            recovery_reason: reason,
            parentId: parent.symbol,
            current_pnl: 0,
            current_roi: 0,
            scale_in_level: 0
        };

        const key = `${parent.symbol}_REC`;
        if (this.stateManager.addTrade(key, recoveryTrade)) {
            this.lastActionTime = Date.now(); // SET TIMESTAMP
            this.log(`🔥 Recovery Triggered: ${parent.symbol}`, 'warning');
            this.orderExecutor.submitCommand({ command: 'OPEN_POSITION', symbol: key, data: { side: type, quantity: finalQty, tp, sl } });
        }
    }

    private close(symbol: string, reason: string) {
        if (this.stateManager.markClosing(symbol)) {
            this.orderExecutor.submitCommand({ command: 'CLOSE_POSITION', symbol, data: { reason } });
        }
    }

    private monitorGlobalROI() {
        // Equity-based monitoring (Realized + Unrealized)
        const equity = this.balance + this.totalUnrealizedPnL;
        const currentGain = equity - this.dailyStartBalance;
        
        if (currentGain >= this.profitTargetManager.currentTarget) {
            this.log(`🎉 Profit Target +$${currentGain.toFixed(2)} Reached (Equity)!`, 'success');
            this.profitTargetManager.setNextTarget();
            
            const symbols = this.stateManager.getAllActiveSymbols();
            symbols.forEach(s => this.close(s, 'Profit Target Reached'));
            
            this.cooldownUntil = Date.now() + (4 * 60 * 60 * 1000); 
            this.dailyStartBalance = this.balance; 
        }

        if (currentGain <= MAX_DAILY_LOSS) {
            this.log("🚨 Emergency Stop Triggered (Max Daily Loss)", 'error');
            this.stop();
        }
    }

    public getFilters(symbol: string): SymbolFilter {
        const baseSymbol = symbol.replace('_REC', '');
        if (this.exchangeInfo[baseSymbol]) return this.exchangeInfo[baseSymbol];
        return { minQty: 0.001, maxQty: 1000, stepSize: 0.001, minNotional: 5, tickSize: 0.01, maxLeverage: 20 };
    }

    private async updateMonitoredSymbols() {
        try {
            const coins = await fetchInitialData();
            if (coins.length === 0) throw new Error("Empty ticker list");
            
            const sorted = coins.sort((a, b) => b.change24h - a.change24h);
            const gainers = sorted.slice(0, 10).map(c => c.pair);
            const losers = sorted.slice(-10).map(c => c.pair);
            
            const rawSymbols = Array.from(new Set([...gainers, ...losers]));
            this.monitoredSymbols = rawSymbols.filter(s => !!this.exchangeInfo[s]);
            
            const excludedCount = rawSymbols.length - this.monitoredSymbols.length;
            this.log(`Scanner: Updated ${this.monitoredSymbols.length} pairs (Excluded ${excludedCount} invalid)`, "info");
        } catch (e: any) {
            this.log(`Scanner Error: ${e.message}`, "error");
        }
    }

    private calculateHeikinAshi(data: any[]): any[] {
        let haData = [];
        let prevOpen = data[0].open;
        let prevClose = data[0].close;
        for (let i = 0; i < data.length; i++) {
            const d = data[i];
            const close = (d.open + d.high + d.low + d.close) / 4;
            const open = i === 0 ? d.open : (prevOpen + prevClose) / 2;
            const high = Math.max(d.high, open, close);
            const low = Math.min(d.low, open, close);
            haData.push({ open, high, low, close });
            prevOpen = open; prevClose = close;
        }
        return haData;
    }

    public log(msg: string, type: BotLog['type'] = 'info') {
        const log: BotLog = { id: Math.random().toString(36), timestamp: Date.now(), message: msg, type };
        this.logs.unshift(log);
        this.logs = this.logs.slice(0, 100);
        this.broadcast();
    }

    public updateConsecutiveStreaks(netResult: number) {
        if (netResult > 0) {
            this.consecutiveWins++;
            this.consecutiveLosses = 0;
        } else {
            this.consecutiveLosses++;
            this.consecutiveWins = 0;
        }

        if (this.consecutiveLosses >= STREAK_THRESHOLD) {
            if (!this.isInverted) {
                this.isInverted = true;
                this.log(`🔄 Strategy Inverted due to ${STREAK_THRESHOLD} consecutive losses`, 'warning');
            }
            this.consecutiveLosses = 0; 
        }

        if (this.isInverted && this.consecutiveWins >= STREAK_THRESHOLD) {
            this.isInverted = false;
            this.log(`✅ Strategy reverted to Normal due to ${STREAK_THRESHOLD} consecutive wins`, 'success');
            this.consecutiveWins = 0; 
        }
    }

    private broadcast() {
        const positions = Array.from(this.stateManager['trades'].values());
        
        // Calculate equity
        const equity = this.balance + this.totalUnrealizedPnL;

        const stats: BotStats = {
            totalTrades: this.completedTrades.length,
            wins: this.completedTrades.filter(t => t.result > 0).length,
            losses: this.completedTrades.filter(t => t.result <= 0).length,
            winRate: 0,
            totalPnL: this.completedTrades.reduce((a, b) => a + b.result, 0),
            activePositions: positions.length,
            balance: this.balance,
            unrealizedPnL: this.totalUnrealizedPnL,
            equity: equity,
            isInverted: this.isInverted,
            dailyStartBalance: this.dailyStartBalance,
            currentTarget: this.profitTargetManager.currentTarget,
            cooldownUntil: this.cooldownUntil,
            consecutiveWins: this.consecutiveWins,
            consecutiveLosses: this.consecutiveLosses,
        };
        if (stats.totalTrades > 0) stats.winRate = (stats.wins / stats.totalTrades) * 100;

        this.onUpdate(stats, positions, this.logs, this.completedTrades);
    }
}
