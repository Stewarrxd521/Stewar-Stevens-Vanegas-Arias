import React from 'react';
import { Coin } from '../types';

interface MarketItemProps {
  coin: Coin;
  onClick: (coin: Coin) => void;
}

const MarketItem: React.FC<MarketItemProps> = ({ coin, onClick }) => {
  const isPositive = coin.change24h >= 0;

  return (
    <div 
      onClick={() => onClick(coin)}
      className="flex items-center justify-between py-4 border-b border-slate-800 active:bg-slate-800/50 cursor-pointer"
    >
      <div className="flex items-center space-x-3">
        <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-white">
            {coin.symbol[0]}
        </div>
        <div>
          <div className="flex items-center space-x-1">
            <span className="text-sm font-bold text-white">{coin.symbol}</span>
            <span className="text-xs text-subtext">/USDT</span>
          </div>
          <div className="text-xs text-subtext">Vol {coin.volume}</div>
        </div>
      </div>
      
      <div className="text-right">
        <div className="text-sm font-medium text-white">${coin.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
        <div className="text-xs text-subtext">${(coin.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      </div>

      <div className={`w-20 py-2 rounded flex items-center justify-center text-sm font-bold ${isPositive ? 'bg-up text-white' : 'bg-down text-white'}`}>
        {isPositive ? '+' : ''}{coin.change24h.toFixed(2)}%
      </div>
    </div>
  );
};

export default MarketItem;