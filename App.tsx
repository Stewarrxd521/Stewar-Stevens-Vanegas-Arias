

import React, { useState, useEffect, useRef } from 'react';
import Navigation from './components/Navigation';
import Home from './pages/Home';
import Trade from './pages/Trade';
import Wallet from './pages/Wallet';
import Chart, { ChartType, IndicatorSettings } from './components/Chart';
import GeminiAnalysis from './components/GeminiAnalysis';
import BotDashboard from './components/BotDashboard';
import { Coin, Tab, BotStats, TradeInfo, BotLog, BotConfig, CompletedTrade } from './types';
import { ArrowLeft, Star, Share2, BarChart2, CandlestickChart, Activity, Settings, Check } from 'lucide-react';
import { fetchInitialData, subscribeToTicker, fetchKlines } from './services/binanceService';
import { BotService } from './services/botService';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>(Tab.HOME);
  const [coins, setCoins] = useState<Coin[]>([]);
  const [selectedCoin, setSelectedCoin] = useState<Coin | null>(null);
  const [chartData, setChartData] = useState<Coin['data']>([]);
  const [loadingChart, setLoadingChart] = useState(false);
  const [chartType, setChartType] = useState<ChartType>('candle');
  const [chartInterval, setChartInterval] = useState('1h');
  
  // Indicator States
  const [showEMA, setShowEMA] = useState(true);
  const [showBB, setShowBB] = useState(false);
  const [showPrediction, setShowPrediction] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [indicatorSettings, setIndicatorSettings] = useState<IndicatorSettings>({
    ema1Period: 9,
    ema2Period: 21,
    bbPeriod: 20,
    bbStd: 2.0,
    predictionLength: 10
  });

  // Bot State
  const [botConfig, setBotConfig] = useState<BotConfig>({
      mode: 'SIMULATION',
      maxConcurrentTrades: 5,
      profitTarget: 2.0,
      autoAdjustMargin: true, // Default to true
      // NOTE: You can hardcode keys here if preferred, or use the UI settings to input them.
      apiKey: "", 
      apiSecret: "" 
  });
  const [botStats, setBotStats] = useState<BotStats>({
    totalTrades: 0, 
    wins: 0, 
    losses: 0, 
    winRate: 0, 
    totalPnL: 0, 
    activePositions: 0, 
    balance: 1000, 
    equity: 1000, // Init same as balance
    unrealizedPnL: 0,
    isInverted: false,
    dailyStartBalance: 1000,
    currentTarget: 2.0,
    cooldownUntil: null,
    consecutiveWins: 0,
    consecutiveLosses: 0,
  });
  const [botPositions, setBotPositions] = useState<TradeInfo[]>([]);
  const [botHistory, setBotHistory] = useState<CompletedTrade[]>([]);
  const [botLogs, setBotLogs] = useState<BotLog[]>([]);
  const [botRunning, setBotRunning] = useState(false);
  const botServiceRef = useRef<BotService | null>(null);

  // Initialize Data
  useEffect(() => {
    const init = async () => {
      try {
        const initialCoins = await fetchInitialData();
        if (initialCoins.length > 0) {
          setCoins(initialCoins);
        }
      } catch (error) {
        console.error("Main Init Failed (likely CORS):", error);
        // Allow app to continue so user can see Bot Tab with logs
      }
    };

    init();

    const ws = subscribeToTicker((updatedMap) => {
      setCoins(prevCoins => {
        if (prevCoins.length === 0) {
           const newCoins = Array.from(updatedMap.values());
           return newCoins.sort((a, b) => b.price - a.price);
        }

        return prevCoins.map(coin => {
           const update = updatedMap.get(coin.pair);
           return update ? { ...coin, ...update } : coin;
        });
      });
      
      setSelectedCoin(prev => {
         if (prev && updatedMap.has(prev.pair)) {
             const update = updatedMap.get(prev.pair)!;
             return { ...update, data: prev.data }; 
         }
         return prev;
      });
    });

    return () => {
      ws.close();
      botServiceRef.current?.stop();
    };
  }, []);

  // Init bot when config changes? No, init once, update later.
  useEffect(() => {
      if (!botServiceRef.current) {
          botServiceRef.current = new BotService(botConfig, (stats: BotStats, positions: TradeInfo[], logs: BotLog[], history: CompletedTrade[]) => {
            setBotStats(stats);
            setBotPositions(positions);
            setBotLogs(logs);
            setBotHistory(history);
          });
      }
  }, []);

  const toggleBot = () => {
    if (botRunning) {
      botServiceRef.current?.stop();
    } else {
      botServiceRef.current?.start();
    }
    setBotRunning(!botRunning);
  };

  const updateBotConfig = (newConfig: BotConfig) => {
      setBotConfig(newConfig);
      botServiceRef.current?.updateConfig(newConfig);
  }

  const loadChartData = async (coinPair: string, interval: string) => {
    setLoadingChart(true);
    setChartData([]); 
    try {
        const klines = await fetchKlines(coinPair, interval);
        setChartData(klines);
    } catch (error) {
        console.error("Failed to load chart data:", error);
    } finally {
        setLoadingChart(false);
    }
  };

  const handleCoinClick = async (coin: Coin) => {
    setSelectedCoin(coin);
    setChartInterval('1h'); // Reset to default on new coin
    await loadChartData(coin.pair, '1h');
  };

  const handleIntervalChange = async (interval: string) => {
    if (!selectedCoin) return;
    setChartInterval(interval);
    await loadChartData(selectedCoin.pair, interval);
  };

  const handleBack = () => {
    setSelectedCoin(null);
  };

  const handleSettingChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setIndicatorSettings(prev => ({
        ...prev,
        [name]: parseFloat(value) || 0
    }));
  };

  // Render Coin Detail View Overlay
  if (selectedCoin) {
    const isUp = selectedCoin.change24h >= 0;

    return (
      <div className="fixed inset-0 bg-background z-50 overflow-y-auto no-scrollbar pb-20">
         {/* Detail Header */}
         <div className="flex items-center justify-between p-4 sticky top-0 bg-background z-10 border-b border-slate-800">
            <button onClick={handleBack} className="text-slate-300">
                <ArrowLeft size={24} />
            </button>
            <div className="flex flex-col items-center">
                <h2 className="text-lg font-bold text-white flex items-center">
                    {selectedCoin.pair}
                    <span className="ml-2 text-xs bg-slate-700 px-1 rounded text-subtext">1x</span>
                </h2>
            </div>
            <div className="flex space-x-4 text-slate-300">
                <Star size={24} />
                <Share2 size={24} />
            </div>
         </div>

         {/* Price Info */}
         <div className="px-4 pt-4 flex justify-between items-end">
             <div>
                 <div className={`text-4xl font-bold ${isUp ? 'text-up' : 'text-down'}`}>
                     {selectedCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                 </div>
                 <div className="flex items-center space-x-2 mt-1">
                     <span className={`text-sm font-medium ${isUp ? 'text-up' : 'text-down'}`}>
                         ≈ ${selectedCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2 })} ({isUp ? '+' : ''}{selectedCoin.change24h.toFixed(2)}%)
                     </span>
                 </div>
             </div>
             <div className="flex flex-col text-right space-y-1">
                 <div className="text-xs text-subtext">24h High <span className="text-white ml-2">{selectedCoin.high24h.toLocaleString()}</span></div>
                 <div className="text-xs text-subtext">24h Low <span className="text-white ml-2">{selectedCoin.low24h.toLocaleString()}</span></div>
                 <div className="text-xs text-subtext">24h Vol(USDT) <span className="text-white ml-2">{selectedCoin.volume}</span></div>
             </div>
         </div>

         {/* Chart Controls */}
         <div className="flex justify-between items-center px-4 mt-6 relative z-30">
            <div className="flex space-x-3 text-xs font-medium text-subtext overflow-x-auto no-scrollbar">
                 {['1m', '5m', '15m', '1h', '4h', '1d'].map(tf => (
                     <button 
                        key={tf} 
                        onClick={() => handleIntervalChange(tf)}
                        className={`px-2 py-1 rounded ${chartInterval === tf ? 'bg-slate-700 text-white' : 'hover:text-slate-200'}`}
                     >
                        {tf.toUpperCase()}
                     </button>
                 ))}
            </div>
            <div className="flex bg-slate-800 rounded p-1 space-x-1 shrink-0 ml-2">
                <button 
                    onClick={() => setChartType('area')}
                    className={`p-1 rounded ${chartType === 'area' ? 'bg-slate-600 text-white' : 'text-subtext'}`}
                    title="Line"
                >
                    <Activity size={14} />
                </button>
                <button 
                    onClick={() => setChartType('candle')}
                    className={`p-1 rounded ${chartType === 'candle' ? 'bg-slate-600 text-white' : 'text-subtext'}`}
                    title="Candles"
                >
                    <BarChart2 size={14} className="rotate-90" />
                </button>
                <button 
                    onClick={() => setChartType('heikin')}
                    className={`p-1 rounded ${chartType === 'heikin' ? 'bg-slate-600 text-white' : 'text-subtext'}`}
                    title="Heikin Ashi"
                >
                    <CandlestickChart size={14} />
                </button>
                <button
                    onClick={() => setShowSettings(!showSettings)}
                    className={`p-1 rounded ${showSettings ? 'bg-primary text-black' : 'text-subtext'}`}
                    title="Indicators"
                >
                   <Settings size={14} />
                </button>
            </div>

            {/* Indicator Settings Dropdown */}
            {showSettings && (
                <div className="absolute top-10 right-4 w-64 bg-surface border border-slate-700 rounded-lg shadow-xl z-40 p-3">
                    <div className="text-xs text-subtext mb-3 font-bold uppercase border-b border-slate-800 pb-2">Indicator Settings</div>
                    
                    <div className="space-y-4 max-h-[300px] overflow-y-auto">
                        {/* EMA Settings */}
                        <div className="space-y-2">
                            <div 
                                className="flex items-center justify-between cursor-pointer"
                                onClick={() => setShowEMA(!showEMA)}
                            >
                                <span className="text-sm font-semibold text-white">EMA</span>
                                {showEMA && <Check size={14} className="text-primary" />}
                            </div>
                            {showEMA && (
                                <div className="grid grid-cols-2 gap-2 mt-1">
                                    <div>
                                        <label className="text-[10px] text-subtext">Fast</label>
                                        <input type="number" name="ema1Period" value={indicatorSettings.ema1Period} onChange={handleSettingChange} className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white" />
                                    </div>
                                    <div>
                                        <label className="text-[10px] text-subtext">Slow</label>
                                        <input type="number" name="ema2Period" value={indicatorSettings.ema2Period} onChange={handleSettingChange} className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white" />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Bollinger Settings */}
                        <div className="space-y-2 pt-2 border-t border-slate-800">
                             <div 
                                className="flex items-center justify-between cursor-pointer"
                                onClick={() => setShowBB(!showBB)}
                            >
                                <span className="text-sm font-semibold text-white">Bollinger Bands</span>
                                {showBB && <Check size={14} className="text-primary" />}
                            </div>
                            {showBB && (
                                <div className="grid grid-cols-2 gap-2 mt-1">
                                    <div>
                                        <label className="text-[10px] text-subtext">Period</label>
                                        <input type="number" name="bbPeriod" value={indicatorSettings.bbPeriod} onChange={handleSettingChange} className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white" />
                                    </div>
                                    <div>
                                        <label className="text-[10px] text-subtext">Std Dev</label>
                                        <input type="number" name="bbStd" value={indicatorSettings.bbStd} onChange={handleSettingChange} className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white" />
                                    </div>
                                </div>
                            )}
                        </div>

                         {/* Prediction Settings */}
                         <div className="space-y-2 pt-2 border-t border-slate-800">
                             <div 
                                className="flex items-center justify-between cursor-pointer"
                                onClick={() => setShowPrediction(!showPrediction)}
                            >
                                <span className="text-sm font-semibold text-up">Ridge AI Prediction</span>
                                {showPrediction && <Check size={14} className="text-primary" />}
                            </div>
                            {showPrediction && (
                                <div className="mt-1">
                                    <div>
                                        <label className="text-[10px] text-subtext">Prediction Length (Candles)</label>
                                        <input type="number" name="predictionLength" value={indicatorSettings.predictionLength} onChange={handleSettingChange} min="1" max="50" className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white" />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
         </div>

         {/* Chart */}
         <div className="mt-2 mb-4 h-80 relative z-0">
             {loadingChart ? (
                 <div className="absolute inset-0 flex items-center justify-center">
                     <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full"></div>
                 </div>
             ) : (
                 <Chart 
                    data={chartData} 
                    type={chartType} 
                    showEMA={showEMA}
                    showBB={showBB}
                    showPrediction={showPrediction}
                    indicatorSettings={indicatorSettings}
                 />
             )}
         </div>

         {/* Gemini Analysis Section */}
         <div className="px-4">
             <GeminiAnalysis coin={selectedCoin} />
         </div>

         {/* Action Buttons */}
         <div className="fixed bottom-0 left-0 right-0 p-4 bg-surface border-t border-slate-800 flex space-x-3 z-20">
             <button 
                onClick={() => { setSelectedCoin(null); setActiveTab(Tab.TRADE); }}
                className="flex-1 bg-up text-white py-3 rounded-lg font-bold"
             >
                 Buy
             </button>
             <button 
                onClick={() => { setSelectedCoin(null); setActiveTab(Tab.TRADE); }}
                className="flex-1 bg-down text-white py-3 rounded-lg font-bold"
             >
                 Sell
             </button>
         </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-slate-100 font-sans selection:bg-primary selection:text-black">
      <div className="max-w-md mx-auto min-h-screen bg-background shadow-2xl relative">
        {activeTab === Tab.HOME && (
          <Home coins={coins} onCoinClick={handleCoinClick} onChangeTab={setActiveTab} />
        )}
        {activeTab === Tab.MARKETS && (
            <div className="pt-4 px-4 pb-20">
                <h1 className="text-2xl font-bold mb-4">Markets</h1>
                <div className="flex space-x-4 mb-4 border-b border-slate-800">
                    <button className="pb-2 border-b-2 border-primary text-white font-bold text-sm">Spot</button>
                    <button className="pb-2 text-subtext font-medium text-sm">Futures</button>
                </div>
                {coins.slice(0, 50).map(coin => (
                    <div key={coin.id} onClick={() => handleCoinClick(coin)} className="cursor-pointer hover:bg-slate-800/50 -mx-2 px-2 rounded">
                         <div className="flex justify-between py-4 items-center border-b border-slate-800">
                             <div>
                                 <div className="font-bold text-sm">{coin.pair}</div>
                                 <div className="text-xs text-subtext">Vol {coin.volume}</div>
                             </div>
                             <div className={`text-sm font-medium ${coin.change24h >= 0 ? 'text-up' : 'text-down'}`}>
                                 ${coin.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                             </div>
                             <div className={`px-4 py-2 rounded text-xs font-bold text-white ${coin.change24h >= 0 ? 'bg-up' : 'bg-down'}`}>
                                 {coin.change24h > 0 ? '+' : ''}{coin.change24h.toFixed(2)}%
                             </div>
                         </div>
                    </div>
                ))}
            </div>
        )}
        {activeTab === Tab.TRADE && (
          <Trade coins={coins} initialCoinId={selectedCoin?.id} />
        )}
        {activeTab === Tab.BOT && (
          <BotDashboard 
            stats={botStats} 
            positions={botPositions} 
            logs={botLogs}
            history={botHistory}
            config={botConfig}
            isRunning={botRunning}
            onToggle={toggleBot}
            onConfigChange={updateBotConfig}
          />
        )}
        {activeTab === Tab.WALLET && (
          <Wallet />
        )}
        {activeTab === Tab.FUTURES && (
           <div className="flex flex-col items-center justify-center h-screen text-subtext pb-20">
               <span className="text-4xl mb-4">🚧</span>
               <p>Futures Trading Coming Soon</p>
           </div>
        )}
        
        <Navigation activeTab={activeTab} onTabChange={setActiveTab} />
      </div>
    </div>
  );
};

export default App;