import React, { useState, useEffect } from 'react';
import { Sparkles, RefreshCw } from 'lucide-react';
import { Coin } from '../types';
import { getCoinAnalysis } from '../services/geminiService';

interface GeminiAnalysisProps {
  coin: Coin;
}

const GeminiAnalysis: React.FC<GeminiAnalysisProps> = ({ coin }) => {
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchAnalysis = async () => {
    setLoading(true);
    const result = await getCoinAnalysis(coin.name, coin.price, coin.change24h);
    setAnalysis(result);
    setLoading(false);
  };

  useEffect(() => {
    setAnalysis(null); // Reset when coin changes
  }, [coin]);

  return (
    <div className="bg-slate-800/40 rounded-xl p-4 my-4 border border-slate-700">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center space-x-2 text-primary">
          <Sparkles size={18} />
          <span className="font-semibold text-sm">Gemini AI Insight</span>
        </div>
        <button 
            onClick={fetchAnalysis}
            className="p-1 hover:bg-slate-700 rounded-full transition-colors"
            disabled={loading}
        >
            <RefreshCw size={14} className={`text-subtext ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
      
      {loading ? (
        <div className="h-12 flex items-center justify-center">
            <span className="text-xs text-subtext animate-pulse">Analyzing market data...</span>
        </div>
      ) : analysis ? (
        <p className="text-sm text-slate-300 leading-relaxed">{analysis}</p>
      ) : (
        <div className="text-center py-2">
            <p className="text-xs text-subtext mb-2">Get real-time AI analysis for {coin.symbol}</p>
            <button 
                onClick={fetchAnalysis}
                className="bg-slate-700 hover:bg-slate-600 text-white text-xs px-3 py-1.5 rounded-full transition-colors"
            >
                Generate Insight
            </button>
        </div>
      )}
    </div>
  );
};

export default GeminiAnalysis;