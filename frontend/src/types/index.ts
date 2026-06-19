export interface Sequence {
  id: string;
  name: string;
  data: string;  // ACGT nucleotides
  length: number;
}

export interface AlignmentResult {
  seq1: string;
  seq2: string;
  aligned1: string;  // with gaps '-'
  aligned2: string;
  score: number;
  identity: number;  // percentage
  gaps: number;
  algorithm: string;
}

export interface PhyloNode {
  name: string;
  branchLength: number;
  children: PhyloNode[];
  x?: number;
  y?: number;
}

export interface GCContent {
  window: number;
  position: number;
  gc: number;
}

export type AnomalyType = 
  | 'length_outlier' 
  | 'gc_content_outlier' 
  | 'distance_outlier' 
  | 'base_composition_anomaly'
  | 'ambiguous_bases'
  | 'high_gap_density';

export interface SequenceAnomaly {
  type: AnomalyType;
  severity: 'low' | 'medium' | 'high';
  message: string;
  metric: number;
  threshold: number;
  zScore?: number;
}

export interface SequenceAnomalyReport {
  sequenceId: string;
  sequenceName: string;
  anomalies: SequenceAnomaly[];
  overallScore: number;
  isAnomaly: boolean;
}

export interface AnomalyDetectionResult {
  reports: SequenceAnomalyReport[];
  anomalyCount: number;
  totalSequences: number;
  detectionTime: Date;
  summary: {
    avgLength: number;
    stdLength: number;
    avgGC: number;
    stdGC: number;
    avgDistance: number;
    stdDistance: number;
  };
}
