

import React, { useState, useEffect } from 'react';
import { Play, Square, Activity, TrendingUp, AlertTriangle, Clock, Settings, History, LayoutDashboard, Database, Wallet } from 'lucide-react';
import { BotStats, TradeInfo, BotLog, BotConfig, CompletedTrade } from '../types';

interface BotDashboardProps {
  stats: BotStats;
  positions: TradeInfo[];
  logs: BotLog[];
  history: CompletedTrade[];
  config: BotConfig;
  isRunning: boolean;
  onToggle: () => void;
  onConfigChange: (cfg: BotConfig) => void;
}

const BotDashboard: React.FC<BotDashboardProps> = ({ stats, positions, logs, history, config, isRunning, onToggle, onConfigChange }) => {
  const [activeTab, setActiveTab] = useState<'dash' | 'history' | 'settings'>('dash');
  const [timeLeft, setTimeLeft] = useState<string>('');

  useEffect(() => {
    if (stats.cooldownUntil) {
      const interval = setInterval(() => {
        const diff = stats.cooldownUntil! - Date.now();
        if (diff <= 0) {
          setTimeLeft('');
        } else {
          const h = Math.floor(diff / (1000 * 60 * 60));
          const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
          const s = Math.floor((diff % (1000 * 60)) / 1000);
          setTimeLeft(`${h}h ${m}m ${s}s`);
        }
      }, 1000);
      return () => clearInterval(interval);
    } else {
      setTimeLeft('');
    }
  }, [stats.cooldownUntil]);

  const profitProgress = stats.equity - stats.dailyStartBalance;
  const progressPercent = Math.min(100, Math.max(0, (profitProgress / stats.currentTarget) * 100));

  return (
    <div className="pb-20 pt-4 px-4 bg-background min-h-screen">
      
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
         <div>
             <h1 className="text-xl font-bold text-white">Bot Manager</h1>
             <div className="text-[10px] text-subtext flex items-center space-x-2">
                 <span>v2.2 Locked & Hedge Logic</span>
                 <span className={`px-1.5 py-0.5 rounded ${stats.isInverted ? 'bg-down/20 text-down' : 'bg-up/20 text-up'}`}>
                     {stats.isInverted ? 'INVERTED' : 'NORMAL'}
                 </span>
             </div>
         </div>
         <div className="flex bg-slate-800 rounded p-1">
             <button onClick={() => setActiveTab('dash')} className={`p-2 rounded ${activeTab === 'dash' ? 'bg-slate-600 text-white' : 'text-subtext'}`}>
                 <LayoutDashboard size={18} />
             </button>
             <button onClick={() => setActiveTab('history')} className={`p-2 rounded ${activeTab === 'history' ? 'bg-slate-600 text-white' : 'text-subtext'}`}>
                 <History size={18} />
             </button>
             <button onClick={() => setActiveTab('settings')} className={`p-2 rounded ${activeTab === 'settings' ? 'bg-slate-600 text-white' : 'text-subtext'}`}>
                 <Settings size={18} />
             </button>
         </div>
      </div>

      {activeTab === 'settings' && (
          <div className="bg-surface rounded-xl p-4 border border-slate-800 space-y-4">
              <h2 className="text-lg font-bold text-white mb-4">Configuration</h2>
              
              <div>
                  <label className="text-xs text-subtext block mb-2">Trading Mode</label>
                  <div className="flex bg-slate-800 rounded p-1">
                      <button 
                        onClick={() => onConfigChange({...config, mode: 'SIMULATION'})}
                        className={`flex-1 py-2 rounded text-sm font-bold ${config.mode === 'SIMULATION' ? 'bg-primary text-black' : 'text-subtext'}`}
                      >
                          Simulation
                      </button>
                      <button 
                        onClick={() => onConfigChange({...config, mode: 'REAL'})}
                        className={`flex-1 py-2 rounded text-sm font-bold ${config.mode === 'REAL' ? 'bg-down text-white' : 'text-subtext'}`}
                      >
                          Real
                      </button>
                  </div>
              </div>

              <div>
                  <label className="text-xs text-subtext block mb-2">API Credentials (Binance Futures)</label>
                  <input 
                      type="text" 
                      value={config.apiKey || ''} 
                      onChange={(e) => onConfigChange({...config, apiKey: e.target.value})} 
                      className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white mb-2 placeholder-slate-600"
                      placeholder="Paste API Key here"
                   />
                   <input 
                      type="password" 
                      value={config.apiSecret || ''} 
                      onChange={(e) => onConfigChange({...config, apiSecret: e.target.value})} 
                      className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white placeholder-slate-600"
                      placeholder="Paste Secret Key here"
                   />
                   <p className="text-[10px] text-subtext mt-1">
                     Credentials are only stored in your browser's memory and are required for REAL mode.
                   </p>
              </div>

              <div className="flex items-center justify-between border-t border-slate-800 pt-4">
                  <div>
                      <label className="text-xs font-bold text-white block">Auto-Adjust Margin</label>
                      <span className="text-[10px] text-subtext">Reduce size if margin is insufficient (Real Mode)</span>
                  </div>
                  <input 
                    type="checkbox" 
                    checked={config.autoAdjustMargin} 
                    onChange={(e) => onConfigChange({...config, autoAdjustMargin: e.target.checked})}
                    className="w-5 h-5 accent-primary bg-slate-800 rounded border-slate-700"
                  />
              </div>

              <div>
                  <label className="text-xs text-subtext block mb-2">Max Concurrent Trades ({config.maxConcurrentTrades})</label>
                  <input 
                    type="range" min="1" max="20" step="1" 
                    value={config.maxConcurrentTrades} 
                    onChange={(e) => onConfigChange({...config, maxConcurrentTrades: Number(e.target.value)})}
                    className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
                  />
              </div>

              <div>
                   <label className="text-xs text-subtext block mb-2">Profit Target ($)</label>
                   <input 
                      type="number" 
                      value={config.profitTarget} 
                      onChange={(e) => onConfigChange({...config, profitTarget: Number(e.target.value)})} 
                      className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white"
                   />
              </div>
          </div>
      )}

      {activeTab === 'history' && (
        <div>
          <h2 className="text-lg font-bold text-white mb-4">Trade History ({history.length})</h2>
          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-2 no-scrollbar">
            {history.length === 0 ? (
              <div className="p-4 text-center text-subtext bg-surface rounded-lg border border-slate-800">No History Yet</div>
            ) : (
              history.map((trade, i) => (
                <div key={i} className="bg-surface rounded-lg border border-slate-800 p-3 text-xs">
                  {/* Header */}
                  <div className="flex justify-between items-center mb-2 pb-2 border-b border-slate-700/50">
                    <div>
                      <span className="font-bold text-base text-white">{trade.symbol}</span>
                      <span className={`ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded ${trade.type === 'LONG' ? 'bg-up/20 text-up' : 'bg-down/20 text-down'}`}>
                        {trade.type} {trade.leverage}x
                      </span>
                      {trade.is_recovery && <span className="ml-2 text-[10px] text-orange-400 bg-orange-500/10 px-1.5 py-0.5 rounded">Recovery</span>}
                    </div>
                    <div className={`font-bold text-base ${trade.result >= 0 ? 'text-up' : 'text-down'}`}>
                      {trade.result >= 0 ? '+' : ''}${trade.result.toFixed(3)}
                    </div>
                  </div>
                  
                  {/* Body Details */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-slate-300">
                    <div className="flex justify-between">
                      <span className="text-subtext">Entry / Exit</span>
                      <span className="font-mono">{trade.entry_price.toFixed(4)} → {trade.exit_price.toFixed(4)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-subtext">ROI</span>
                      <span className={`font-mono font-semibold ${trade.roi >= 0 ? 'text-up' : 'text-down'}`}>
                        {trade.roi.toFixed(2)}%
                      </span>
                    </div>
                     <div className="flex justify-between">
                      <span className="text-subtext">Fees</span>
                      <span className="font-mono">${trade.fees.toFixed(4)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-subtext">PnL (Net)</span>
                      <span className={`font-mono font-semibold ${trade.result >= 0 ? 'text-up' : 'text-down'}`}>
                        ${trade.result.toFixed(3)}
                      </span>
                    </div>
                    <div className="flex justify-between col-span-2">
                      <span className="text-subtext">Time</span>
                      <span className="font-mono text-[11px]">
                        {new Date(trade.entry_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} → {new Date(trade.exit_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </span>
                    </div>
                     <div className="flex justify-between col-span-2">
                      <span className="text-subtext">Reason</span>
                      <span className="font-mono text-right">{trade.reason}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'dash' && (
        <>
          {/* Dashboard Main */}
          <div className="bg-surface rounded-xl p-4 mb-4 border border-slate-800">
            <div className="flex justify-between items-start mb-4">
              <div className="space-y-1">
                <div className="flex items-center space-x-2 text-subtext">
                   <Wallet size={14} />
                   <span className="text-xs">Account Equity</span>
                </div>
                <div className="text-2xl font-bold text-white flex items-center">
                    ${stats.equity.toFixed(2)}
                    {stats.unrealizedPnL !== 0 && (
                        <span className={`ml-2 text-sm font-medium ${stats.unrealizedPnL >= 0 ? 'text-up' : 'text-down'}`}>
                            ({stats.unrealizedPnL >= 0 ? '+' : ''}{stats.unrealizedPnL.toFixed(2)})
                        </span>
                    )}
                </div>
                <div className="text-[10px] text-subtext">Wallet Balance: ${stats.balance.toFixed(2)}</div>
              </div>
              <button 
                onClick={onToggle}
                disabled={!!stats.cooldownUntil}
                className={`p-3 rounded-full shadow-lg transition-transform active:scale-95 ${!!stats.cooldownUntil ? 'bg-slate-700 cursor-not-allowed text-subtext' : isRunning ? 'bg-down text-white' : 'bg-up text-white'}`}
              >
                {stats.cooldownUntil ? <Clock size={20} /> : isRunning ? <Square size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
              </button>
            </div>

            {stats.cooldownUntil && (
              <div className="bg-slate-800/80 border border-primary/30 p-3 rounded-lg mb-4 flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-primary">
                      <Clock size={16} />
                      <span className="text-sm font-bold">Cooldown</span>
                  </div>
                  <span className="text-sm font-mono text-white">{timeLeft}</span>
              </div>
            )}

            <div className="mb-4">
                <div className="flex justify-between text-xs text-subtext mb-1">
                    <span>Daily PnL: <span className={profitProgress >= 0 ? 'text-up' : 'text-down'}>${profitProgress.toFixed(2)}</span></span>
                    <span>Target: ${stats.currentTarget.toFixed(2)}</span>
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-primary transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-800/50 p-3 rounded-lg">
                <div className="text-xs text-subtext mb-1">Active / Max</div>
                <div className="text-lg font-bold text-white">{stats.activePositions} / {config.maxConcurrentTrades}</div>
              </div>
              <div className="bg-slate-800/50 p-3 rounded-lg">
                <div className="text-xs text-subtext mb-1">Consecutive Streak</div>
                <div className="text-lg font-bold text-white">
                  {stats.consecutiveWins > 0 && <span className="text-up">W{stats.consecutiveWins}</span>}
                  {stats.consecutiveLosses > 0 && <span className="text-down">L{stats.consecutiveLosses}</span>}
                  {stats.consecutiveWins === 0 && stats.consecutiveLosses === 0 && '-'}
                </div>
              </div>
            </div>
          </div>

          {/* Active Positions */}
          <h2 className="text-sm font-bold text-white mb-2 flex items-center">
            <Activity size={16} className="mr-2 text-primary" /> Active Positions
          </h2>
          <div className="space-y-2 mb-6">
            {positions.length === 0 ? (
              <div className="text-center py-6 text-subtext text-xs bg-slate-800/30 rounded-lg border border-dashed border-slate-700">
                {stats.cooldownUntil ? 'Bot is in cooldown mode.' : isRunning ? 'Scanning 20 symbols for Heikin Ashi signals...' : 'Bot is stopped.'}
              </div>
            ) : (
              positions.map((p, idx) => (
                <div key={idx} className={`bg-surface border ${p.is_recovery_mode ? 'border-orange-500/50' : 'border-slate-800'} rounded-lg p-3 relative overflow-hidden`}>
                  {p.is_recovery_mode && (
                      <div className="absolute top-0 right-0 bg-orange-500 text-white text-[9px] px-2 py-0.5 font-bold rounded-bl flex items-center">
                          <AlertTriangle size={8} className="mr-1" /> RECOVERY
                      </div>
                  )}
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center space-x-2">
                      <div className={`w-1 h-8 rounded-full ${p.trade_type === 'LONG' ? 'bg-up' : 'bg-down'}`}></div>
                      <div>
                          <div className="font-bold text-sm text-white flex items-center">
                              {p.symbol.replace('_REC', '')}
                              {p.parentId && <span className="ml-2 text-[9px] text-subtext bg-slate-800 px-1 rounded">Child</span>}
                          </div>
                          <div className={`text-[10px] font-bold ${p.trade_type === 'LONG' ? 'text-up' : 'text-down'}`}>
                            {p.trade_type}
                          </div>
                      </div>
                    </div>
                    <div className="text-right">
                      {/* NEW: ROI Display */}
                      <div className={`text-sm font-bold ${(p.current_pnl || 0) >= 0 ? 'text-up' : 'text-down'}`}>
                          ${(p.current_pnl || 0).toFixed(2)} ({(p.current_roi || 0).toFixed(2)}%)
                      </div>
                      <div className="text-[10px] text-subtext mt-1">Entry: ${p.entry_price.toFixed(4)}</div>
                    </div>
                  </div>
                  {/* Detailed Info Grid */}
                  <div className="grid grid-cols-3 gap-2 mt-2 pt-2 border-t border-slate-800/50 text-[10px]">
                      <div>
                          <span className="text-subtext block">Size</span>
                          <span className="text-white font-mono">{p.quantity.toFixed(3)}</span>
                      </div>
                      <div className="text-center">
                          <span className="text-subtext block">TP / SL</span>
                          <span className="text-white font-mono">${p.current_tp.toFixed(3)} / ${p.current_sl.toFixed(3)}</span>
                      </div>
                      <div className="text-right">
                          <span className="text-subtext block">Attempts</span>
                          <span className="text-white font-mono">{p.recovery_attempts}/{p.max_recovery_attempts}</span>
                      </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Logs */}
          <h2 className="text-sm font-bold text-white mb-2 flex items-center">
            <TrendingUp size={16} className="mr-2 text-subtext" /> Live Logs
          </h2>
          <div className="bg-black/20 rounded-lg p-2 h-48 overflow-y-auto space-y-2 font-mono text-[10px]">
            {logs.map(log => (
              <div key={log.id} className="flex space-x-2">
                <span className="text-slate-500 shrink-0">
                  {new Date(log.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'})}
                </span>
                <span className={`
                  ${log.type === 'success' ? 'text-up' : ''}
                  ${log.type === 'error' ? 'text-down' : ''}
                  ${log.type === 'warning' ? 'text-orange-400' : ''}
                  ${log.type === 'info' ? 'text-slate-300' : ''}
                `}>
                  {log.message}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default BotDashboard;