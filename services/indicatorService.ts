
// Matrix utilities for Ridge Regression
const transpose = (matrix: number[][]): number[][] => {
  if (!matrix || matrix.length === 0 || !matrix[0]) return [];
  return matrix[0].map((_, i) => matrix.map(row => row[i]));
};

const multiply = (a: number[][], b: number[][]): number[][] => {
  if (!a || !b || a.length === 0 || b.length === 0 || !a[0] || !b[0]) return [];
  const result: number[][] = [];
  for (let i = 0; i < a.length; i++) {
    result[i] = [];
    for (let j = 0; j < b[0].length; j++) {
      let sum = 0;
      for (let k = 0; k < a[0].length; k++) {
        sum += a[i][k] * b[k][j];
      }
      result[i][j] = sum;
    }
  }
  return result;
};

const add = (a: number[][], b: number[][]): number[][] => {
  if (!a || !b || a.length !== b.length) return [];
  return a.map((row, i) => row.map((val, j) => val + (b[i]?.[j] || 0)));
};

const multiplyScalar = (matrix: number[][], scalar: number): number[][] => {
  return matrix.map(row => row.map(val => val * scalar));
};

const identity = (size: number): number[][] => {
  const I: number[][] = [];
  for (let i = 0; i < size; i++) {
    I[i] = [];
    for (let j = 0; j < size; j++) {
      I[i][j] = i === j ? 1 : 0;
    }
  }
  return I;
};

const solve = (A: number[][], b: number[]): number[] => {
  // Simplified Gaussian elimination for small matrices
  if (!A || A.length === 0 || !b) return new Array(A.length).fill(0);
  const n = A.length;
  // Clone to avoid mutation
  const M = A.map(row => [...row]);
  const v = [...b];
  const x = new Array(n).fill(0);

  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(M[j][i]) > Math.abs(M[maxRow][i])) maxRow = j;
    }
    [M[i], M[maxRow]] = [M[maxRow], M[i]];
    [v[i], v[maxRow]] = [v[maxRow], v[i]];

    for (let j = i + 1; j < n; j++) {
      const factor = M[j][i] / M[i][i];
      for (let k = i; k < n; k++) M[j][k] -= factor * M[i][k];
      v[j] -= factor * v[i];
    }
  }

  for (let i = n - 1; i >= 0; i--) {
    let sum = 0;
    for (let j = i + 1; j < n; j++) sum += M[i][j] * x[j];
    x[i] = (v[i] - sum) / M[i][i];
  }
  return x;
};

// Indicator Calculations
export const calculateEMA = (data: number[], period: number): (number | null)[] => {
  const k = 2 / (period + 1);
  const emaArr: (number | null)[] = [];
  let prev: number;

  data.forEach((val, i) => {
    if (i < period - 1) {
      emaArr.push(null);
    } else if (i === period - 1) {
      const sum = data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
      prev = sum / period;
      emaArr.push(prev);
    } else {
      prev = val * k + prev! * (1 - k);
      emaArr.push(prev);
    }
  });
  return emaArr;
};

export const calculateBollingerBands = (data: number[], period: number, stdMult: number) => {
  const middle: (number | null)[] = [];
  const upper: (number | null)[] = [];
  const lower: (number | null)[] = [];

  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      middle.push(null);
      upper.push(null);
      lower.push(null);
      continue;
    }
    const slice = data.slice(i - period + 1, i + 1);
    const mean = slice.reduce((sum, val) => sum + val, 0) / period;
    const variance = slice.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / period;
    const stdDev = Math.sqrt(variance);

    middle.push(mean);
    upper.push(mean + stdMult * stdDev);
    lower.push(mean - stdMult * stdDev);
  }
  return { middle, upper, lower };
};

// Price Predictor Class
export class PricePredictor {
  public predictionData: { index: number; price: number }[] = [];
  public accuracy: number = 0;
  public samplesUsed: number = 0;
  
  constructor() {}

  public calculate(data: any[], bbUpper: (number | null)[], bbLower: (number | null)[], bbMiddle: (number | null)[], length: number = 10) {
    if (data.length < 50) return;

    // We need at least 5 previous candles for some features (ROC-5)
    // And valid BB data
    let validStart = bbUpper.findIndex(v => v !== null);
    validStart = Math.max(validStart, 5); 
    
    if (validStart === -1 || data.length - validStart < 50) return;

    const features: number[][] = [];
    const targets: number[] = [];

    // --- FEATURE ENGINEERING (STATIONARY) ---
    // Instead of raw prices, we use normalized inputs so the model 
    // works correctly over long periods (1500 candles) where price levels change.
    
    for (let i = validStart; i < data.length - length; i++) {
      const price = data[i].close;
      const prev1 = data[i-1].close;
      const prev3 = data[i-3].close;
      const prev5 = data[i-5].close;
      
      const bbM = bbMiddle[i]!;
      const bbU = bbUpper[i]!;
      const bbL = bbLower[i]!;
      const bbWidth = bbU - bbL;

      features.push([
        1, // Bias
        (price - bbM) / (bbM || 1), // Distance from BB Middle (Normalized)
        (bbWidth) / (bbM || 1),     // Bandwidth %
        (price - bbL) / (bbWidth || 1), // %B (Position inside bands)
        (price - prev1) / prev1,    // ROC 1 (1-candle return)
        (price - prev3) / prev3,    // ROC 3
        (price - prev5) / prev5,    // ROC 5
        (data[i].high - data[i].low) / price // Relative Volatility
      ]);

      // Target: Future return %
      const futurePrice = data[i + length].close;
      targets.push((futurePrice - price) / price);
    }

    this.samplesUsed = features.length;
    if (features.length < 20) return;

    // Ridge Regression
    const XT = transpose(features);
    const XTX = multiply(XT, features);
    const I = identity(features[0].length);
    const alpha = 0.1; // Lower alpha for normalized features
    const regularized = add(XTX, multiplyScalar(I, alpha));
    const XTy = multiply(XT, targets.map(t => [t]));
    
    const XTyFlat = XTy.map(row => row[0]);
    const coefficients = solve(regularized, XTyFlat);

    // Predict Future
    this.predictionData = [];
    const lastIndex = data.length - 1;
    let currentPrice = data[lastIndex].close;
    
    // Iterative prediction
    for (let i = 0; i < length; i++) {
      // For future steps, we approximate features based on current projected state
      // This is a simplification; in a real autoregressive model we'd update history.
      
      // Use last known real BB data for context, assuming bands stay roughly similar for short prediction
      const bbM = bbMiddle[lastIndex] || currentPrice;
      const bbU = bbUpper[lastIndex] || currentPrice * 1.02;
      const bbL = bbLower[lastIndex] || currentPrice * 0.98;
      const bbWidth = bbU - bbL;

      // Note: For ROC features in future steps, we reuse the last known volatility 
      // because we don't simulate full candle history for the future steps here.
      const feature = [
        1,
        (currentPrice - bbM) / (bbM || 1),
        (bbWidth) / (bbM || 1),
        (currentPrice - bbL) / (bbWidth || 1),
        0, // ROC 1 (Neutral assumption for projection iteration)
        0, // ROC 3
        0, // ROC 5
        (data[lastIndex].high - data[lastIndex].low) / currentPrice
      ];

      // Predicted % change
      const changePct = feature.reduce((sum, val, idx) => sum + val * (coefficients[idx] || 0), 0);
      currentPrice = currentPrice * (1 + changePct);

      this.predictionData.push({
        index: data.length + i,
        price: currentPrice
      });
    }

    // Accuracy Calculation (Directional)
    let correct = 0;
    features.forEach((feat, idx) => {
        const pred = feat.reduce((sum, val, fIdx) => sum + val * (coefficients[fIdx] || 0), 0);
        if ((pred > 0 && targets[idx] > 0) || (pred < 0 && targets[idx] < 0)) correct++;
    });
    this.accuracy = (correct / features.length) * 100;
  }
}
