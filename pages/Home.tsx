import React, { useMemo, useState } from 'react';
import { Bell, Search, Scan, Download, Upload, CreditCard, Gift, Grid } from 'lucide-react';
import MarketItem from '../components/MarketItem';
import { Coin, Tab } from '../types';

interface HomeProps {
  coins: Coin[];
  onCoinClick: (coin: Coin) => void;
  onChangeTab: (tab: Tab) => void;
}

const QuickAction = ({ icon: Icon, label }: { icon: any, label: string }) => (
  <div className="flex flex-col items-center space-y-2">
    <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-primary">
      <Icon size={20} />
    </div>
    <span className="text-[11px] text-subtext">{label}</span>
  </div>
);

type ListTab = 'favorites' | 'hot' | 'gainers' | 'losers';

const Home: React.FC<HomeProps> = ({ coins, onCoinClick, onChangeTab }) => {
  const [activeListTab, setActiveListTab] = useState<ListTab>('hot');

  // Filter and Sort Logic
  const displayCoins = useMemo(() => {
      let sorted = [...coins];
      switch (activeListTab) {
          case 'gainers':
              return sorted.sort((a, b) => b.change24h - a.change24h).slice(0, 20);
          case 'losers':
              return sorted.sort((a, b) => a.change24h - b.change24h).slice(0, 20);
          case 'favorites':
              // Demo favorites: BTC, ETH, SOL, BNB
              return sorted.filter(c => ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'].includes(c.pair));
          case 'hot':
          default:
              // Sort by Volume (assuming mock volume string parsing needed or provided by API)
              // Since volume is a string "34.2B", we rely on the API sort usually.
              // For now, let's assume 'hot' is just the default provided order or sorted by pure price/vol volatility
              // Let's sort by volume if possible, or just standard API order (usually Market Cap desc)
              // Simple approximation: Sort by Volume value if possible, otherwise keep as is
              return sorted.slice(0, 20); // Just top 20
      }
  }, [coins, activeListTab]);

  return (
    <div className="pb-20 pt-2 px-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center">
            <span className="text-xs font-bold">U</span>
        </div>
        <div className="flex-1 mx-4 relative">
          <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
            <Search size={16} className="text-subtext" />
          </div>
          <input 
            type="text" 
            placeholder="Search Coin" 
            className="w-full bg-slate-800 rounded-full py-2 pl-10 pr-4 text-sm text-white focus:outline-none focus:ring-1 focus:ring-primary placeholder-subtext"
          />
        </div>
        <div className="flex items-center space-x-4 text-subtext">
            <Scan size={20} />
            <Bell size={20} />
        </div>
      </div>

      {/* Hero / Balance Banner */}
      <div className="mb-6">
        <div className="text-subtext text-xs mb-1">Total Balance (BTC)</div>
        <div className="text-3xl font-bold text-white mb-1">0.24150231</div>
        <div className="text-sm text-subtext">≈ $15,432.21</div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        <QuickAction icon={Download} label="Deposit" />
        <QuickAction icon={CreditCard} label="Buy Crypto" />
        <QuickAction icon={Upload} label="Withdraw" />
        <QuickAction icon={Gift} label="Referral" />
        <QuickAction icon={Grid} label="More" />
      </div>

      {/* Featured Section */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white">Hot Coins</h2>
            <button onClick={() => onChangeTab(Tab.MARKETS)} className="text-xs text-subtext">View All</button>
        </div>
        
        <div className="grid grid-cols-3 gap-2">
            {coins.slice(0, 3).map(coin => (
                <div key={coin.id} onClick={() => onCoinClick(coin)} className="bg-slate-800/50 p-3 rounded-lg text-center cursor-pointer">
                    <div className="text-xs font-bold mb-1">{coin.pair}</div>
                    <div className={`text-sm font-semibold mb-1 ${coin.change24h >= 0 ? 'text-up' : 'text-down'}`}>
                        {coin.price.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </div>
                    <div className={`text-[10px] ${coin.change24h >= 0 ? 'text-up' : 'text-down'}`}>
                        {coin.change24h > 0 ? '+' : ''}{coin.change24h.toFixed(2)}%
                    </div>
                </div>
            ))}
            {coins.length === 0 && (
                <div className="col-span-3 text-center text-xs text-subtext py-4">Loading Markets...</div>
            )}
        </div>
      </div>

      {/* List */}
      <div>
        <div className="flex space-x-6 border-b border-slate-800 pb-2 mb-2 overflow-x-auto no-scrollbar">
            <button 
                onClick={() => setActiveListTab('favorites')}
                className={`text-sm font-medium whitespace-nowrap ${activeListTab === 'favorites' ? 'text-white border-b-2 border-primary pb-2 -mb-2.5' : 'text-subtext'}`}
            >
                Favorites
            </button>
            <button 
                onClick={() => setActiveListTab('hot')}
                className={`text-sm font-medium whitespace-nowrap ${activeListTab === 'hot' ? 'text-white border-b-2 border-primary pb-2 -mb-2.5' : 'text-subtext'}`}
            >
                Hot
            </button>
            <button 
                onClick={() => setActiveListTab('gainers')}
                className={`text-sm font-medium whitespace-nowrap ${activeListTab === 'gainers' ? 'text-white border-b-2 border-primary pb-2 -mb-2.5' : 'text-subtext'}`}
            >
                Gainers
            </button>
            <button 
                onClick={() => setActiveListTab('losers')}
                className={`text-sm font-medium whitespace-nowrap ${activeListTab === 'losers' ? 'text-white border-b-2 border-primary pb-2 -mb-2.5' : 'text-subtext'}`}
            >
                Losers
            </button>
        </div>
        <div className="flex flex-col min-h-[300px]">
            {displayCoins.map(coin => (
                <MarketItem key={coin.id} coin={coin} onClick={onCoinClick} />
            ))}
            {displayCoins.length === 0 && coins.length > 0 && (
                <div className="text-center py-8 text-subtext text-xs">No coins found in this category</div>
            )}
        </div>
      </div>
    </div>
  );
};

export default Home;