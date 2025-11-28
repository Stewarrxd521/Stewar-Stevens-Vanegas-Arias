
import React, { useEffect, useRef, useMemo, useState } from 'react';
import { Coin } from '../types';
import { calculateEMA, calculateBollingerBands, PricePredictor } from '../services/indicatorService';

export type ChartType = 'area' | 'candle' | 'heikin';

export interface IndicatorSettings {
  ema1Period: number;
  ema2Period: number;
  bbPeriod: number;
  bbStd: number;
  predictionLength: number;
}

interface ChartProps {
  data: Coin['data'];
  type: ChartType;
  showEMA: boolean;
  showBB: boolean;
  showPrediction: boolean;
  indicatorSettings: IndicatorSettings;
}

const Chart: React.FC<ChartProps> = ({ data, type, showEMA, showBB, showPrediction, indicatorSettings }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visibleCandles, setVisibleCandles] = useState(100); // Default Zoom

  // Data processing for Heikin Ashi and Indicators
  const processedData = useMemo(() => {
    if (!data || data.length === 0) return { candles: [], ema1: [], ema2: [], bb: null, predictor: null };

    // 1. Calculate Heikin Ashi if needed, or use Standard
    let candles = [];
    if (type === 'heikin') {
      let prevOpen = data[0].open;
      let prevClose = data[0].close;
      candles = data.map((d, i) => {
        const haClose = (d.open + d.high + d.low + d.close) / 4;
        const haOpen = i === 0 ? d.open : (prevOpen + prevClose) / 2;
        const haHigh = Math.max(d.high, haOpen, haClose);
        const haLow = Math.min(d.low, haOpen, haClose);
        prevOpen = haOpen;
        prevClose = haClose;
        return { ...d, open: haOpen, high: haHigh, low: haLow, close: haClose, originalClose: d.close };
      });
    } else {
      candles = data.map(d => ({ ...d, originalClose: d.close }));
    }

    // 2. Indicators (Always based on original close prices)
    const closes = data.map(d => d.close);
    const ema1 = calculateEMA(closes, indicatorSettings.ema1Period);
    const ema2 = calculateEMA(closes, indicatorSettings.ema2Period);
    const bb = calculateBollingerBands(closes, indicatorSettings.bbPeriod, indicatorSettings.bbStd);
    
    // 3. Prediction
    const predictor = new PricePredictor();
    if (showPrediction) {
      predictor.calculate(data, bb.upper, bb.lower, bb.middle, indicatorSettings.predictionLength);
    }

    return { candles, ema1, ema2, bb, predictor };
  }, [data, type, showPrediction, indicatorSettings]); // Re-calc when settings change

  // Drawing Logic
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || processedData.candles.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = container.getBoundingClientRect();
      
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const W = rect.width;
      const H = rect.height;
      
      // Layout config
      const padRight = 50; // Space for price labels
      const padBottom = 20;
      const chartW = W - padRight;
      const chartH = H - padBottom;

      // Slice data for Viewport
      const totalCandles = processedData.candles.length;
      const viewSize = Math.min(visibleCandles, totalCandles);
      const startIndex = Math.max(0, totalCandles - viewSize);
      const viewData = processedData.candles.slice(startIndex);
      const viewIndices = Array.from({length: viewData.length}, (_, i) => startIndex + i);

      // Determine Y Scale (Min/Max Price)
      let minPrice = Infinity;
      let maxPrice = -Infinity;

      viewData.forEach(d => {
        if (d.low < minPrice) minPrice = d.low;
        if (d.high > maxPrice) maxPrice = d.high;
      });

      // Adjust scale for Bollinger Bands if visible
      if (showBB && processedData.bb) {
        viewIndices.forEach(idx => {
          const upper = processedData.bb?.upper[idx];
          const lower = processedData.bb?.lower[idx];
          if (upper && upper > maxPrice) maxPrice = upper;
          if (lower && lower < minPrice) minPrice = lower;
        });
      }

      // Add padding to price range
      const range = maxPrice - minPrice || 1;
      minPrice -= range * 0.05;
      maxPrice += range * 0.05;
      const finalRange = maxPrice - minPrice;

      // Coordinate Helpers
      const getX = (i: number) => (i * (chartW / viewSize)) + (chartW / viewSize) / 2;
      const getY = (price: number) => chartH - ((price - minPrice) / finalRange) * chartH;
      const candleWidth = Math.max(1, (chartW / viewSize) * 0.7);

      // --- Draw Grid ---
      ctx.strokeStyle = '#2B3139';
      ctx.lineWidth = 1;
      ctx.beginPath();
      // Horizontal lines
      for (let i = 0; i < 5; i++) {
        const y = (chartH / 4) * i;
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        // Price Label
        const price = maxPrice - (i * finalRange / 4);
        ctx.fillStyle = '#848E9C';
        ctx.font = '10px Inter';
        ctx.fillText(price.toFixed(2), chartW + 5, y + 3);
      }
      ctx.stroke();

      // --- Draw Bollinger Bands ---
      if (showBB && processedData.bb) {
         ctx.fillStyle = 'rgba(156, 39, 176, 0.15)'; // Transparent Purple
         ctx.strokeStyle = '#9C27B0';
         ctx.lineWidth = 1;
         
         ctx.beginPath();
         let first = true;
         // Draw Upper Line
         viewIndices.forEach((idx, i) => {
             const val = processedData.bb?.upper[idx];
             if (val) {
                 const x = getX(i);
                 const y = getY(val);
                 if (first) { ctx.moveTo(x, y); first = false; }
                 else ctx.lineTo(x, y);
             }
         });
         // Draw Lower Line (backwards to close shape)
         for (let i = viewIndices.length - 1; i >= 0; i--) {
             const idx = viewIndices[i];
             const val = processedData.bb?.lower[idx];
             if (val) {
                 const x = getX(i);
                 const y = getY(val);
                 ctx.lineTo(x, y);
             }
         }
         ctx.closePath();
         ctx.fill();
         ctx.stroke(); // Borders
      }

      // --- Draw Candles / Area ---
      if (type === 'area') {
         ctx.beginPath();
         ctx.strokeStyle = '#FCD535';
         ctx.lineWidth = 2;
         const gradient = ctx.createLinearGradient(0, 0, 0, chartH);
         gradient.addColorStop(0, 'rgba(252, 213, 53, 0.2)');
         gradient.addColorStop(1, 'rgba(252, 213, 53, 0)');
         
         viewData.forEach((d, i) => {
             const x = getX(i);
             const y = getY(d.close);
             if (i === 0) ctx.moveTo(x, y);
             else ctx.lineTo(x, y);
         });
         ctx.stroke();
         
         // Fill Area
         ctx.lineTo(getX(viewData.length - 1), chartH);
         ctx.lineTo(getX(0), chartH);
         ctx.closePath();
         ctx.fillStyle = gradient;
         ctx.fill();

      } else {
         // Candles or Heikin
         viewData.forEach((d, i) => {
             const x = getX(i);
             const openY = getY(d.open);
             const closeY = getY(d.close);
             const highY = getY(d.high);
             const lowY = getY(d.low);
             const isUp = d.close >= d.open;
             
             ctx.strokeStyle = isUp ? '#0ECB81' : '#F6465D';
             ctx.fillStyle = isUp ? '#0ECB81' : '#F6465D';
             ctx.lineWidth = 1;

             // Wick
             ctx.beginPath();
             ctx.moveTo(x, highY);
             ctx.lineTo(x, lowY);
             ctx.stroke();

             // Body
             const bodyHeight = Math.max(Math.abs(openY - closeY), 1);
             ctx.fillRect(x - candleWidth/2, Math.min(openY, closeY), candleWidth, bodyHeight);
         });
      }

      // --- Draw EMAs ---
      const drawLine = (dataArr: (number|null)[], color: string) => {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        let started = false;
        viewIndices.forEach((idx, i) => {
            const val = dataArr[idx];
            if (val !== null && val !== undefined) {
                const x = getX(i);
                const y = getY(val);
                if (!started) { ctx.moveTo(x, y); started = true; }
                else ctx.lineTo(x, y);
            }
        });
        ctx.stroke();
      };

      if (showEMA) {
          drawLine(processedData.ema1, '#2196F3'); // Blue EMA 1
          drawLine(processedData.ema2, '#FF9800'); // Orange EMA 2
      }

      // --- Draw Prediction ---
      if (showPrediction && processedData.predictor && processedData.predictor.predictionData.length > 0) {
          const preds = processedData.predictor.predictionData;
          ctx.beginPath();
          ctx.strokeStyle = '#00FF00';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 3]); // Dotted Line
          
          // Start from last real candle
          const lastRealX = getX(viewData.length - 1);
          const lastRealY = getY(viewData[viewData.length - 1].close);
          ctx.moveTo(lastRealX, lastRealY);

          preds.forEach((p, i) => {
             // Calculate X for future points (assuming uniform spacing)
             const spacing = chartW / viewSize;
             const x = lastRealX + (i + 1) * spacing;
             const y = getY(p.price);
             ctx.lineTo(x, y);
             
             // Draw dot
             ctx.fillStyle = '#00FF00';
             ctx.beginPath();
             ctx.arc(x, y, 2, 0, Math.PI * 2);
             ctx.fill();
             ctx.moveTo(x, y); // Move back for line continuation
          });
          ctx.stroke();
          ctx.setLineDash([]); // Reset dash

          // Draw Accuracy Text AND Samples used
          ctx.fillStyle = '#00FF00';
          ctx.font = 'bold 12px Inter';
          ctx.textAlign = 'left';
          ctx.fillText(`AI Acc: ${processedData.predictor.accuracy.toFixed(1)}%`, 10, 20);
          ctx.fillStyle = '#848E9C';
          ctx.font = '10px Inter';
          ctx.fillText(`Samples: ${processedData.predictor.samplesUsed}`, 10, 35);
      }

      // Current Price Line
      const last = viewData[viewData.length - 1];
      if (last) {
        const y = getY(last.close);
        ctx.strokeStyle = '#FCD535';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(chartW, y);
        ctx.stroke();
        ctx.setLineDash([]);
        
        // Price Tag
        ctx.fillStyle = '#FCD535';
        ctx.fillRect(chartW, y - 10, padRight, 20);
        ctx.fillStyle = '#000';
        ctx.font = 'bold 11px Inter';
        ctx.fillText(last.close.toFixed(2), chartW + 4, y + 4);
      }
    };

    draw();

    // Resize Observer
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    return () => ro.disconnect();

  }, [processedData, visibleCandles, type, showEMA, showBB, showPrediction]);

  // Zoom Handler
  const handleWheel = (e: React.WheelEvent) => {
      e.preventDefault(); // Stop page scroll if we could
      const delta = e.deltaY > 0 ? 5 : -5;
      setVisibleCandles(prev => Math.min(Math.max(20, prev + delta), 1500));
  };

  return (
    <div className="relative w-full h-full">
        <div ref={containerRef} className="w-full h-full" onWheel={handleWheel}>
            <canvas ref={canvasRef} className="block" />
        </div>
        
        {/* Mobile Zoom Slider Overlay */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-1/2 bg-slate-800/80 rounded-full px-4 py-1 flex items-center space-x-2 backdrop-blur-sm opacity-50 hover:opacity-100 transition-opacity">
            <span className="text-[10px] text-white">Zoom</span>
            <input 
                type="range" 
                min="20" 
                max="1500" 
                value={visibleCandles} 
                onChange={(e) => setVisibleCandles(Number(e.target.value))}
                className="w-full h-1 bg-slate-600 rounded-lg appearance-none cursor-pointer"
            />
        </div>
    </div>
  );
};

export default Chart;
