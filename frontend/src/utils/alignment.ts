import type { AlignmentResult, GCContent, PhyloNode, SequenceAnomaly, SequenceAnomalyReport, AnomalyDetectionResult, AnomalyType } from '../types';

/**
 * Needleman-Wunsch global alignment algorithm
 */
export function needlemanWunsch(
  seq1: string,
  seq2: string,
  match = 1,
  mismatch = -1,
  gap = -2
): AlignmentResult {
  const n = seq1.length;
  const m = seq2.length;

  // Initialize scoring matrix
  const score: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

  for (let i = 0; i <= n; i++) score[i][0] = i * gap;
  for (let j = 0; j <= m; j++) score[0][j] = j * gap;

  // Fill scoring matrix
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const matchScore = score[i - 1][j - 1] + (seq1[i - 1] === seq2[j - 1] ? match : mismatch);
      const deleteScore = score[i - 1][j] + gap;
      const insertScore = score[i][j - 1] + gap;
      score[i][j] = Math.max(matchScore, deleteScore, insertScore);
    }
  }

  // Traceback from bottom-right
  let aligned1 = '';
  let aligned2 = '';
  let i = n;
  let j = m;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && score[i][j] === score[i - 1][j - 1] + (seq1[i - 1] === seq2[j - 1] ? match : mismatch)) {
      aligned1 = seq1[i - 1] + aligned1;
      aligned2 = seq2[j - 1] + aligned2;
      i--;
      j--;
    } else if (i > 0 && score[i][j] === score[i - 1][j] + gap) {
      aligned1 = seq1[i - 1] + aligned1;
      aligned2 = '-' + aligned2;
      i--;
    } else {
      aligned1 = '-' + aligned1;
      aligned2 = seq2[j - 1] + aligned2;
      j--;
    }
  }

  const finalScore = score[n][m];
  const matches = countMatches(aligned1, aligned2);
  const gaps = countGaps(aligned1, aligned2);
  const identity = aligned1.length > 0 ? (matches / aligned1.length) * 100 : 0;

  return {
    seq1,
    seq2,
    aligned1,
    aligned2,
    score: finalScore,
    identity: Math.round(identity * 100) / 100,
    gaps,
    algorithm: 'Needleman-Wunsch (全局比对)'
  };
}

/**
 * Smith-Waterman local alignment algorithm
 */
export function smithWaterman(
  seq1: string,
  seq2: string,
  match = 2,
  mismatch = -1,
  gap = -2
): AlignmentResult {
  const n = seq1.length;
  const m = seq2.length;

  const score: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  let maxScore = 0;
  let maxI = 0;
  let maxJ = 0;

  // Fill scoring matrix
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const matchScore = score[i - 1][j - 1] + (seq1[i - 1] === seq2[j - 1] ? match : mismatch);
      const deleteScore = score[i - 1][j] + gap;
      const insertScore = score[i][j - 1] + gap;
      score[i][j] = Math.max(0, matchScore, deleteScore, insertScore);

      if (score[i][j] > maxScore) {
        maxScore = score[i][j];
        maxI = i;
        maxJ = j;
      }
    }
  }

  // Traceback from max score cell, stop at 0
  let aligned1 = '';
  let aligned2 = '';
  let i = maxI;
  let j = maxJ;

  while (i > 0 && j > 0 && score[i][j] > 0) {
    if (score[i][j] === score[i - 1][j - 1] + (seq1[i - 1] === seq2[j - 1] ? match : mismatch)) {
      aligned1 = seq1[i - 1] + aligned1;
      aligned2 = seq2[j - 1] + aligned2;
      i--;
      j--;
    } else if (score[i][j] === score[i - 1][j] + gap) {
      aligned1 = seq1[i - 1] + aligned1;
      aligned2 = '-' + aligned2;
      i--;
    } else {
      aligned1 = '-' + aligned1;
      aligned2 = seq2[j - 1] + aligned2;
      j--;
    }
  }

  const matches = countMatches(aligned1, aligned2);
  const gaps = countGaps(aligned1, aligned2);
  const identity = aligned1.length > 0 ? (matches / aligned1.length) * 100 : 0;

  return {
    seq1,
    seq2,
    aligned1,
    aligned2,
    score: maxScore,
    identity: Math.round(identity * 100) / 100,
    gaps,
    algorithm: 'Smith-Waterman (局部比对)'
  };
}

/**
 * Calculate GC content using sliding window
 */
export function calculateGCContent(seq: string, windowSize = 50): GCContent[] {
  const results: GCContent[] = [];
  const upperSeq = seq.toUpperCase();

  for (let i = 0; i <= upperSeq.length - windowSize; i++) {
    const window = upperSeq.substring(i, i + windowSize);
    let gcCount = 0;
    for (const base of window) {
      if (base === 'G' || base === 'C') gcCount++;
    }
    results.push({
      window: windowSize,
      position: i + Math.floor(windowSize / 2),
      gc: Math.round((gcCount / windowSize) * 10000) / 100
    });
  }

  return results;
}

/**
 * Calculate pairwise distance matrix from sequences
 */
export function calculateDistanceMatrix(sequences: { name: string; data: string }[]): number[][] {
  const n = sequences.length;
  const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const result = needlemanWunsch(sequences[i].data, sequences[j].data);
      // Distance = 1 - (identity / 100)
      const distance = 1 - result.identity / 100;
      matrix[i][j] = distance;
      matrix[j][i] = distance;
    }
  }

  return matrix;
}

/**
 * Simple Neighbor-Joining algorithm to build a phylogenetic tree
 */
export function buildNJTree(distMatrix: number[][], names: string[]): PhyloNode {
  const n = names.length;

  if (n === 0) {
    return { name: 'empty', branchLength: 0, children: [] };
  }
  if (n === 1) {
    return { name: names[0], branchLength: 0, children: [] };
  }
  if (n === 2) {
    const halfDist = distMatrix[0][1] / 2;
    return {
      name: 'root',
      branchLength: 0,
      children: [
        { name: names[0], branchLength: halfDist, children: [] },
        { name: names[1], branchLength: halfDist, children: [] }
      ]
    };
  }

  // Work with mutable copies
  let dist: number[][] = distMatrix.map(row => [...row]);
  let nodes: PhyloNode[] = names.map(name => ({ name, branchLength: 0, children: [] }));
  let active = Array.from({ length: n }, (_, i) => i);

  while (active.length > 2) {
    const size = active.length;

    // Calculate Q matrix
    let minQ = Infinity;
    let minI = 0;
    let minJ = 1;

    // Row sums for active indices
    const rowSum: number[] = new Array(size).fill(0);
    for (let ai = 0; ai < size; ai++) {
      for (let aj = 0; aj < size; aj++) {
        if (ai !== aj) {
          rowSum[ai] += dist[active[ai]][active[aj]];
        }
      }
    }

    for (let ai = 0; ai < size; ai++) {
      for (let aj = ai + 1; aj < size; aj++) {
        const q = (size - 2) * dist[active[ai]][active[aj]] - rowSum[ai] - rowSum[aj];
        if (q < minQ) {
          minQ = q;
          minI = ai;
          minJ = aj;
        }
      }
    }

    const idxI = active[minI];
    const idxJ = active[minJ];

    // Calculate branch lengths
    const dIJ = dist[idxI][idxJ];
    const branchI = dIJ / 2 + (rowSum[minI] - rowSum[minJ]) / (2 * (size - 2));
    const branchJ = dIJ - branchI;

    // Create new node
    const newNode: PhyloNode = {
      name: `(${nodes[idxI].name},${nodes[idxJ].name})`,
      branchLength: 0,
      children: [
        { ...nodes[idxI], branchLength: Math.max(0, branchI) },
        { ...nodes[idxJ], branchLength: Math.max(0, branchJ) }
      ]
    };

    // Update distance matrix (add new row/column)
    const newIdx = dist.length;
    const newRow: number[] = new Array(newIdx + 1).fill(0);
    for (let k = 0; k < newIdx; k++) {
      if (k !== idxI && k !== idxJ) {
        const dNew = (dist[idxI][k] + dist[idxJ][k] - dIJ) / 2;
        newRow[k] = dNew;
      }
    }

    // Expand matrix
    for (let r = 0; r < dist.length; r++) {
      dist[r].push(newRow[r] || 0);
    }
    dist.push(newRow);

    nodes.push(newNode);

    // Update active list
    active = active.filter(a => a !== idxI && a !== idxJ);
    active.push(newIdx);
  }

  // Join last two nodes
  if (active.length === 2) {
    const lastDist = dist[active[0]][active[1]] / 2;
    return {
      name: 'root',
      branchLength: 0,
      children: [
        { ...nodes[active[0]], branchLength: lastDist },
        { ...nodes[active[1]], branchLength: lastDist }
      ]
    };
  }

  return nodes[active[0]];
}

// Helper functions
function countMatches(a1: string, a2: string): number {
  let count = 0;
  for (let i = 0; i < Math.min(a1.length, a2.length); i++) {
    if (a1[i] === a2[i] && a1[i] !== '-') count++;
  }
  return count;
}

function countGaps(a1: string, a2: string): number {
  let count = 0;
  for (let i = 0; i < Math.max(a1.length, a2.length); i++) {
    const c1 = i < a1.length ? a1[i] : '-';
    const c2 = i < a2.length ? a2[i] : '-';
    if (c1 === '-' || c2 === '-') count++;
  }
  return count;
}

/**
 * Mock DNA sequences - COI gene fragments (~100bp each)
 * Realistic ACGT with ~2-15% differences between them
 */
export const MOCK_SEQUENCES = [
  {
    id: 'human',
    name: 'Human (Homo sapiens)',
    data: 'ATGCTTTCGACTATTTCGACATCTATTTTACTGGTCATCTTAGGAATCTGGGCAATGATCCAAAGATATCTTCAATTCGCCTTCTACTATGAACATACCATCAATAATTTTTTAATTTCAATTATACCTTTACCACTTGAAACATTAATCGATCGAAAAATTTTAACTCAATTAAGATTTTTTCCATCAACGGCTATTTCAATAGTAGATCAACTCATTTTTATCAATAATATTATCAATTTTAGTGTAA'
  },
  {
    id: 'chimp',
    name: 'Chimp (Pan troglodytes)',
    data: 'ATGCTTTCGACTATTTCGACATCTATTTTACTGGTCATCTTAGGAATCTGGGCAATGATCCAAAGATATCTTCAATTCGCCTTCTACTATGAACATACCATCAATAATTTTTTAATTTCAATTATACCTTTACCACTTGAAACATTAATCGATCGAAAAATTTTAACTCAATTAAGATTTTTTCCATCAACGGCTATTTCAATAGTAGATCAACTCATTTTTATCAATAATATTATCAATTTTAGTGTAA'
  },
  {
    id: 'gorilla',
    name: 'Gorilla (Gorilla gorilla)',
    data: 'ATGCTTTCGACTATCTCGACATCTATTTTACTGGTCATCTTAGGAATCTGGGCAATGATCCAAAGATATCTTCAATTCGCCTTCTACTATGAACATACCATCAATAATTTTCTAATTTCAATTATACCTTTACCACTTGAAACATTAATCGATCGAAAAATTTTAACTCAATTAAGATTTTTTCCATCAACGGCTATTTCAATAGTAGATCAACTCATTTTCATCAATAATATTATCAATTTTAGTGCAA'
  },
  {
    id: 'mouse',
    name: 'Mouse (Mus musculus)',
    data: 'ATGCTTTCGACTATCTCGACATCTATTTCACTAGTCATCTTAGGAATCTGGGCAATAATCCAAAGATATCTTCAATTCGCCTTCTACTCTGAACATACCATCAATAACTTTCTAATTTCAATTATACCTTTACCACTTGAAACATTAATCAATCGAAAAATTTTAACTCAATTAAGATTTTTTCCATCAACGGCAATTTCAATAGTAGATCAACTCATTTTCATCAATAATATCATCAATTTTAGTGCAA'
  },
  {
    id: 'zebrafish',
    name: 'Zebrafish (Danio rerio)',
    data: 'ATGATTTCGACTATCTCAACATCTATCTTACTAGTCATCTTAGGAATTTGGGCAATGATCCAAAGATACCTTCAATTCGCCTTCTACTCTGAACATACCATCAATAACTTTCTGATTTCAATTATGCCTTTACCATTGGAAACATTAATCAATCGAAAAATTTTAACTCAATTAAGGTTTTTTCCATCAACAGCAATTTCAATAGTAGATCAACTCATTTTCATCAACAATATCATCAATTTTAGTACAA'
  }
];

// ==================== 异常检测算法 ====================

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const squaredDiffs = arr.map(x => Math.pow(x - m, 2));
  return Math.sqrt(mean(squaredDiffs));
}

function zScore(value: number, arr: number[]): number {
  const s = std(arr);
  if (s === 0) return 0;
  return (value - mean(arr)) / s;
}

function getSeverity(absZ: number): 'low' | 'medium' | 'high' {
  if (absZ >= 3) return 'high';
  if (absZ >= 2) return 'medium';
  return 'low';
}

function calculateSingleGC(seq: string): number {
  if (seq.length === 0) return 0;
  const upper = seq.toUpperCase();
  let gc = 0;
  for (const base of upper) {
    if (base === 'G' || base === 'C') gc++;
  }
  return (gc / seq.length) * 100;
}

function calculateBaseComposition(seq: string): Record<string, number> {
  const upper = seq.toUpperCase();
  const counts: Record<string, number> = { A: 0, T: 0, G: 0, C: 0 };
  for (const base of upper) {
    if (base in counts) counts[base]++;
  }
  const total = upper.length || 1;
  return {
    A: (counts.A / total) * 100,
    T: (counts.T / total) * 100,
    G: (counts.G / total) * 100,
    C: (counts.C / total) * 100
  };
}

function countAmbiguousBases(seq: string): number {
  const upper = seq.toUpperCase();
  let count = 0;
  for (const base of upper) {
    if (base !== 'A' && base !== 'T' && base !== 'G' && base !== 'C' && base !== '-') {
      count++;
    }
  }
  return count;
}

export function detectLengthAnomalies(sequences: { id: string; name: string; data: string }[]): Map<string, SequenceAnomaly> {
  const result = new Map<string, SequenceAnomaly>();
  if (sequences.length < 3) return result;

  const lengths = sequences.map(s => s.data.length);
  const avgLen = mean(lengths);
  const threshold = avgLen * 0.5;

  for (const seq of sequences) {
    const len = seq.data.length;
    const z = Math.abs(zScore(len, lengths));
    if (len < avgLen * 0.5 || len > avgLen * 1.5 || z >= 2) {
      result.set(seq.id, {
        type: 'length_outlier',
        severity: getSeverity(z),
        message: `序列长度 ${len}bp 偏离群体均值 ${Math.round(avgLen)}bp (±${Math.round(avgLen * 0.5)}bp)`,
        metric: len,
        threshold: threshold,
        zScore: z
      });
    }
  }
  return result;
}

export function detectGCContentAnomalies(sequences: { id: string; name: string; data: string }[]): Map<string, SequenceAnomaly> {
  const result = new Map<string, SequenceAnomaly>();
  if (sequences.length < 3) return result;

  const gcContents = sequences.map(s => calculateSingleGC(s.data));
  const avgGC = mean(gcContents);
  const stdGC = std(gcContents);
  const threshold = stdGC * 2;

  for (let i = 0; i < sequences.length; i++) {
    const seq = sequences[i];
    const gc = gcContents[i];
    const z = Math.abs(zScore(gc, gcContents));
    if (z >= 2) {
      result.set(seq.id, {
        type: 'gc_content_outlier',
        severity: getSeverity(z),
        message: `GC含量 ${gc.toFixed(1)}% 偏离群体均值 ${avgGC.toFixed(1)}% (Z=${z.toFixed(2)})`,
        metric: gc,
        threshold: avgGC,
        zScore: z
      });
    }
  }
  return result;
}

export function detectDistanceAnomalies(sequences: { id: string; name: string; data: string }[]): Map<string, SequenceAnomaly> {
  const result = new Map<string, SequenceAnomaly>();
  if (sequences.length < 4) return result;

  const seqData = sequences.map(s => ({ name: s.name, data: s.data }));
  const distMatrix = calculateDistanceMatrix(seqData);

  const avgDistances = distMatrix.map(row => {
    const others = row.filter(d => d !== 0);
    return mean(others);
  });

  const globalAvgDist = mean(avgDistances);
  const threshold = globalAvgDist * 1.5;

  for (let i = 0; i < sequences.length; i++) {
    const seq = sequences[i];
    const avgDist = avgDistances[i];
    const z = Math.abs(zScore(avgDist, avgDistances));
    if (z >= 2 || avgDist > threshold) {
      result.set(seq.id, {
        type: 'distance_outlier',
        severity: getSeverity(z),
        message: `与其他序列平均遗传距离 ${avgDist.toFixed(4)} 偏高 (群体均值 ${globalAvgDist.toFixed(4)})`,
        metric: avgDist,
        threshold: threshold,
        zScore: z
      });
    }
  }
  return result;
}

export function detectBaseCompositionAnomalies(sequences: { id: string; name: string; data: string }[]): Map<string, SequenceAnomaly> {
  const result = new Map<string, SequenceAnomaly>();
  if (sequences.length < 3) return result;

  const comps = sequences.map(s => calculateBaseComposition(s.data));
  const bases = ['A', 'T', 'G', 'C'];

  for (const base of bases) {
    const values = comps.map(c => c[base]);
    for (let i = 0; i < sequences.length; i++) {
      const seq = sequences[i];
      const val = values[i];
      const z = Math.abs(zScore(val, values));
      if (z >= 2.5 && !result.has(seq.id)) {
        result.set(seq.id, {
          type: 'base_composition_anomaly',
          severity: getSeverity(z),
          message: `${base} 碱基占比 ${val.toFixed(1)}% 异常偏高/低 (Z=${z.toFixed(2)})`,
          metric: val,
          threshold: mean(values),
          zScore: z
        });
      }
    }
  }
  return result;
}

export function detectAmbiguousBases(sequences: { id: string; name: string; data: string }[]): Map<string, SequenceAnomaly> {
  const result = new Map<string, SequenceAnomaly>();

  for (const seq of sequences) {
    const ambCount = countAmbiguousBases(seq.data);
    const pct = seq.data.length > 0 ? (ambCount / seq.data.length) * 100 : 0;
    const threshold = 1;
    if (pct >= threshold || ambCount > 0) {
      result.set(seq.id, {
        type: 'ambiguous_bases',
        severity: pct >= 5 ? 'high' : pct >= 1 ? 'medium' : 'low',
        message: ambCount > 0 
          ? `包含 ${ambCount} 个非标准碱基 (${pct.toFixed(2)}%)，可能存在测序错误`
          : `序列中存在非标准碱基字符`,
        metric: pct,
        threshold: threshold
      });
    }
  }
  return result;
}

export function runFullAnomalyDetection(
  sequences: { id: string; name: string; data: string }[]
): AnomalyDetectionResult {
  const reports: SequenceAnomalyReport[] = [];
  const anomalyMap: Map<string, SequenceAnomaly[]> = new Map();

  const detectors = [
    detectLengthAnomalies,
    detectGCContentAnomalies,
    detectDistanceAnomalies,
    detectBaseCompositionAnomalies,
    detectAmbiguousBases
  ];

  for (const detector of detectors) {
    const detected = detector(sequences);
    detected.forEach((anomaly, seqId) => {
      if (!anomalyMap.has(seqId)) {
        anomalyMap.set(seqId, []);
      }
      anomalyMap.get(seqId)!.push(anomaly);
    });
  }

  for (const seq of sequences) {
    const anomalies = anomalyMap.get(seq.id) || [];
    const overallScore = anomalies.reduce((acc, a) => {
      const weight = a.severity === 'high' ? 3 : a.severity === 'medium' ? 2 : 1;
      return acc + weight * (a.zScore || 1);
    }, 0);
    reports.push({
      sequenceId: seq.id,
      sequenceName: seq.name,
      anomalies,
      overallScore: Math.round(overallScore * 100) / 100,
      isAnomaly: anomalies.length > 0
    });
  }

  const lengths = sequences.map(s => s.data.length);
  const gcContents = sequences.map(s => calculateSingleGC(s.data));
  
  let avgDistance = 0;
  if (sequences.length >= 2) {
    const seqData = sequences.map(s => ({ name: s.name, data: s.data }));
    const distMatrix = calculateDistanceMatrix(seqData);
    const allDists: number[] = [];
    for (let i = 0; i < distMatrix.length; i++) {
      for (let j = i + 1; j < distMatrix[i].length; j++) {
        allDists.push(distMatrix[i][j]);
      }
    }
    avgDistance = mean(allDists);
  }

  const anomalyCount = reports.filter(r => r.isAnomaly).length;

  reports.sort((a, b) => b.overallScore - a.overallScore);

  return {
    reports,
    anomalyCount,
    totalSequences: sequences.length,
    detectionTime: new Date(),
    summary: {
      avgLength: Math.round(mean(lengths) * 100) / 100,
      stdLength: Math.round(std(lengths) * 100) / 100,
      avgGC: Math.round(mean(gcContents) * 100) / 100,
      stdGC: Math.round(std(gcContents) * 100) / 100,
      avgDistance: Math.round(avgDistance * 10000) / 10000,
      stdDistance: 0
    }
  };
}
