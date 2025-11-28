import React, { useState, useEffect } from 'react';
import { MoreHorizontal, Star } from 'lucide-react';
import { Coin, Order } from '../types';
import { fetchOrderBook } from '../services/binanceService';

interface TradeProps {
  initialCoinId?: string;
  coins: Coin[];
  onCoinChange?: (coin: Coin) => void;
}

const Trade: React.FC<TradeProps> = ({ initialCoinId, coins }) => {
  const [activeCoin, setActiveCoin] = useState<Coin | null>(null);
  const [orderType, setOrderType] = useState<'buy' | 'sell'>('buy');
  const [price, setPrice] = useState<string>('0');
  const [amount, setAmount] = useState<string>('');
  const [orderBook, setOrderBook] = useState<{ bids: Order[], asks: Order[] }>({ bids: [], asks: [] });
  
  // Set active coin based on props or default to first
  useEffect(() => {
    if (coins.length > 0) {
        const found = coins.find(c => c.id === initialCoinId);
        const nextCoin = found || coins[0];
        setActiveCoin(nextCoin);
        setPrice(nextCoin.price.toString());
    }
  }, [coins, initialCoinId]);

  // Fetch Orderbook when active coin changes
  useEffect(() => {
    if (activeCoin) {
        const fetchBook = async () => {
            const data = await fetchOrderBook(activeCoin.pair);
            setOrderBook(data);
        };
        fetchBook();
        // Poll for order book updates every 3 seconds for demo purposes
        // (In production, use a WebSocket for depth)
        const interval = setInterval(fetchBook, 3000);
        return () => clearInterval(interval);
    }
  }, [activeCoin?.pair]); // Only re-run if symbol changes

  if (!activeCoin) return <div className="h-screen flex items-center justify-center text-subtext">Loading Market...</div>;

  return (
    <div className="pb-20 pt-2 px-2 h-screen flex flex-col bg-background">
      {/* Header */}
      <div className="flex items-center justify-between h-10 px-2 mb-2">
        <div className="flex items-center space-x-2">
           <MoreHorizontal className="text-subtext" size={24} />
           <div className="flex flex-col">
              <div className="flex items-center space-x-1">
                 <span className="text-lg font-bold text-white">{activeCoin.pair}</span>
                 <span className={`text-xs px-1 rounded ${activeCoin.change24h >= 0 ? 'bg-up/20 text-up' : 'bg-down/20 text-down'}`}>
                    {activeCoin.change24h.toFixed(2)}%
                 </span>
              </div>
           </div>
        </div>
        <div className="flex items-center space-x-4 text-subtext">
            <Star size={20} />
            <div className="bg-slate-800 p-1 rounded">
               <div className="w-1 h-1 bg-white rounded-full mx-0.5" />
               <div className="w-1 h-1 bg-white rounded-full mx-0.5 my-0.5" />
            </div>
        </div>
      </div>

      <div className="flex flex-1 space-x-4 overflow-hidden">
         {/* Left: Trade Form */}
         <div className="w-[55%] flex flex-col space-y-4">
             <div className="flex bg-slate-800 rounded-lg p-0.5">
                 <button 
                    onClick={() => setOrderType('buy')}
                    className={`flex-1 py-1.5 text-sm font-bold rounded ${orderType === 'buy' ? 'bg-up text-white' : 'text-subtext'}`}
                 >
                    Buy
                 </button>
                 <button 
                    onClick={() => setOrderType('sell')}
                    className={`flex-1 py-1.5 text-sm font-bold rounded ${orderType === 'sell' ? 'bg-down text-white' : 'text-subtext'}`}
                 >
                    Sell
                 </button>
             </div>

             <div className="space-y-3">
                 <select className="w-full bg-slate-800 text-white text-sm p-2 rounded border border-transparent focus:border-primary outline-none">
                     <option>Limit</option>
                     <option>Market</option>
                     <option>Stop Limit</option>
                 </select>

                 <div className="relative">
                    <div className="absolute left-3 top-2.5 text-subtext text-xs pointer-events-none">Price (USDT)</div>
                    <div className="flex items-center bg-slate-800 rounded border border-slate-700">
                        <button className="px-3 text-xl text-primary">-</button>
                        <input 
                            type="number" 
                            className="w-full bg-transparent text-white text-center py-2 text-sm font-bold outline-none" 
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                        />
                        <button className="px-3 text-xl text-primary">+</button>
                    </div>
                 </div>

                 <div className="relative">
                    <div className="absolute left-3 top-2.5 text-subtext text-xs pointer-events-none">Amount ({activeCoin.symbol})</div>
                    <input 
                        type="number" 
                        placeholder="Amount"
                        className="w-full bg-slate-800 rounded border border-slate-700 py-2 pl-3 pr-3 text-right text-white text-sm font-bold outline-none placeholder-slate-600" 
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                    />
                 </div>
                 
                 <div className="grid grid-cols-4 gap-2">
                     {[25, 50, 75, 100].map(p => (
                         <button key={p} className="bg-slate-800 text-subtext text-[10px] py-1 rounded border border-slate-700">{p}%</button>
                     ))}
                 </div>

                 <div className="relative pt-2">
                     <div className="flex justify-between text-xs text-subtext mb-1">
                         <span>Avail</span>
                         <span className="text-white">0.0000 USDT</span>
                     </div>
                     <button className={`w-full py-3 rounded text-base font-bold text-white ${orderType === 'buy' ? 'bg-up' : 'bg-down'}`}>
                         {orderType === 'buy' ? 'Buy ' + activeCoin.symbol : 'Sell ' + activeCoin.symbol}
                     </button>
                 </div>
             </div>
         </div>

         {/* Right: Order Book */}
         <div className="flex-1 flex flex-col">
             <div className="flex justify-between text-[10px] text-subtext mb-1">
                 <span>Price</span>
                 <span>Amount</span>
             </div>
             
             {/* Sells */}
             <div className="flex-1 flex flex-col justify-end space-y-0.5 overflow-hidden">
                 {orderBook.asks.map((order, i) => (
                     <div key={i} className="flex justify-between text-[11px] relative cursor-pointer hover:bg-slate-800" onClick={() => setPrice(order.price.toString())}>
                         <div className="absolute right-0 top-0 bottom-0 bg-down/20" style={{ width: `${Math.min(order.amount * 10, 100)}%` }} />
                         <span className="text-down z-10">{order.price.toFixed(2)}</span>
                         <span className="text-slate-300 z-10">{order.amount.toFixed(3)}</span>
                     </div>
                 ))}
             </div>

             {/* Current Price */}
             <div className="py-2 flex flex-col items-center justify-center my-1 border-y border-slate-800">
                 <span className={`text-lg font-bold ${activeCoin.change24h >= 0 ? 'text-up' : 'text-down'}`}>
                     {activeCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                 </span>
                 <span className="text-[10px] text-subtext">≈ ${activeCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
             </div>

             {/* Buys */}
             <div className="flex-1 flex flex-col justify-start space-y-0.5 overflow-hidden">
                 {orderBook.bids.map((order, i) => (
                     <div key={i} className="flex justify-between text-[11px] relative cursor-pointer hover:bg-slate-800" onClick={() => setPrice(order.price.toString())}>
                         <div className="absolute right-0 top-0 bottom-0 bg-up/20" style={{ width: `${Math.min(order.amount * 10, 100)}%` }} />
                         <span className="text-up z-10">{order.price.toFixed(2)}</span>
                         <span className="text-slate-300 z-10">{order.amount.toFixed(3)}</span>
                     </div>
                 ))}
             </div>
             
             {/* Order Book Selector */}
             <div className="h-8 mt-2 flex justify-between items-center border-t border-slate-800">
                <div className="flex space-x-2">
                    {/* Visual indicators for order book mode */}
                    <div className="w-4 h-4 rounded bg-slate-700 flex flex-col gap-[1px] p-[2px]">
                         <div className="h-full bg-down rounded-[1px]"></div>
                         <div className="h-full bg-up rounded-[1px]"></div>
                    </div>
                </div>
                <div className="text-[10px] text-subtext">0.1</div>
             </div>
         </div>
      </div>
    </div>
  );
};

export default Trade;