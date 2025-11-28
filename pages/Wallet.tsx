import React from 'react';
import { Eye, ChevronRight, History } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';

const data = [
  { name: 'BTC', value: 45, color: '#F7931A' },
  { name: 'ETH', value: 25, color: '#627EEA' },
  { name: 'USDT', value: 20, color: '#26A17B' },
  { name: 'Others', value: 10, color: '#848E9C' },
];

const Wallet: React.FC = () => {
  return (
    <div className="pb-20 bg-background min-h-screen">
      {/* Header */}
      <div className="pt-4 px-4 pb-6 bg-surface">
        <div className="flex items-center justify-between mb-6">
            <div className="flex bg-slate-800 rounded-lg p-1">
                <div className="px-4 py-1 bg-surface rounded text-sm font-semibold text-white">Exchange</div>
                <div className="px-4 py-1 text-sm font-medium text-subtext">Web3</div>
            </div>
            <History className="text-subtext" size={20} />
        </div>
        
        <div className="flex items-center space-x-2 text-subtext mb-2">
            <span className="text-xs">Total Balance</span>
            <Eye size={14} />
        </div>
        <div className="flex items-baseline space-x-2 mb-1">
            <h1 className="text-3xl font-bold text-white">0.24150231</h1>
            <span className="text-sm font-bold text-white">BTC</span>
        </div>
        <div className="text-sm text-subtext mb-6">≈ $15,432.21</div>

        <div className="flex space-x-3">
            <button className="flex-1 bg-primary text-background py-2 rounded-lg text-sm font-semibold">Deposit</button>
            <button className="flex-1 bg-slate-700 text-white py-2 rounded-lg text-sm font-semibold">Withdraw</button>
            <button className="flex-1 bg-slate-700 text-white py-2 rounded-lg text-sm font-semibold">Transfer</button>
        </div>
      </div>

      {/* Asset Analysis */}
      <div className="mt-2 bg-surface p-4">
         <div className="flex justify-between items-center mb-4">
            <h2 className="text-base font-semibold text-white">Asset Allocation</h2>
            <ChevronRight size={16} className="text-subtext" />
         </div>
         <div className="flex items-center">
            <div className="w-32 h-32">
                 <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                    <Pie
                        data={data}
                        innerRadius={40}
                        outerRadius={60}
                        paddingAngle={5}
                        dataKey="value"
                        stroke="none"
                    >
                        {data.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                    </Pie>
                    </PieChart>
                </ResponsiveContainer>
            </div>
            <div className="flex-1 pl-4 space-y-2">
                {data.map((item) => (
                    <div key={item.name} className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                            <span className="text-xs text-subtext">{item.name}</span>
                        </div>
                        <span className="text-xs font-medium text-white">{item.value}%</span>
                    </div>
                ))}
            </div>
         </div>
      </div>

      {/* Balances List */}
      <div className="mt-2 bg-surface">
         {['USDT', 'BTC', 'ETH', 'BNB', 'SOL'].map((coin) => (
             <div key={coin} className="flex items-center justify-between p-4 border-b border-slate-800 last:border-0">
                <div className="flex items-center space-x-3">
                     <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs text-white font-bold">
                        {coin[0]}
                     </div>
                     <span className="text-base font-bold text-white">{coin}</span>
                </div>
                <div className="text-right">
                    <div className="text-sm font-bold text-white">0.00000000</div>
                    <div className="text-xs text-subtext">$0.00</div>
                </div>
             </div>
         ))}
      </div>
    </div>
  );
};

export default Wallet;