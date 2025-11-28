import React from 'react';
import { Home, BarChart2, ArrowLeftRight, Wallet, PieChart, Bot } from 'lucide-react';
import { Tab } from '../types';

interface NavigationProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
}

const Navigation: React.FC<NavigationProps> = ({ activeTab, onTabChange }) => {
  const getTabClass = (tab: Tab) => {
    const baseClass = "flex flex-col items-center justify-center w-full h-full space-y-1";
    return activeTab === tab ? `${baseClass} text-primary` : `${baseClass} text-subtext hover:text-slate-200`;
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 h-16 bg-surface border-t border-slate-800 z-50 pb-safe">
      <div className="flex justify-between items-center h-full max-w-md mx-auto px-2">
        <button onClick={() => onTabChange(Tab.HOME)} className={getTabClass(Tab.HOME)}>
          <Home size={20} />
          <span className="text-[10px] font-medium">Home</span>
        </button>
        <button onClick={() => onTabChange(Tab.MARKETS)} className={getTabClass(Tab.MARKETS)}>
          <BarChart2 size={20} />
          <span className="text-[10px] font-medium">Markets</span>
        </button>
        <button onClick={() => onTabChange(Tab.TRADE)} className={getTabClass(Tab.TRADE)}>
          <ArrowLeftRight size={20} />
          <span className="text-[10px] font-medium">Trade</span>
        </button>
        <button onClick={() => onTabChange(Tab.BOT)} className={getTabClass(Tab.BOT)}>
          <Bot size={20} />
          <span className="text-[10px] font-medium">Bot</span>
        </button>
        <button onClick={() => onTabChange(Tab.WALLET)} className={getTabClass(Tab.WALLET)}>
          <Wallet size={20} />
          <span className="text-[10px] font-medium">Wallets</span>
        </button>
      </div>
    </div>
  );
};

export default Navigation;