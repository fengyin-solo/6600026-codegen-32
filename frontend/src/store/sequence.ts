import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { Sequence, AlignmentResult, GCContent, PhyloNode, AnomalyDetectionResult } from '../types';
import {
  needlemanWunsch,
  smithWaterman,
  calculateGCContent,
  calculateDistanceMatrix,
  buildNJTree,
  MOCK_SEQUENCES,
  runFullAnomalyDetection
} from '../utils/alignment';

export const useSequenceStore = defineStore('sequence', () => {
  const sequences = ref<Sequence[]>([]);
  const alignmentResult = ref<AlignmentResult | null>(null);
  const currentAlgorithm = ref<'nw' | 'sw'>('nw');
  const gcData = ref<GCContent[]>([]);
  const phyloTree = ref<PhyloNode | null>(null);
  const selectedSeq1 = ref<string>('');
  const selectedSeq2 = ref<string>('');
  const anomalyResult = ref<AnomalyDetectionResult | null>(null);
  const isDetectingAnomalies = ref(false);
  const anomalyDismissed = ref<Set<string>>(new Set());

  const alignmentIdentity = computed(() => {
    return alignmentResult.value ? alignmentResult.value.identity : 0;
  });

  const alignmentScore = computed(() => {
    return alignmentResult.value ? alignmentResult.value.score : 0;
  });

  const activeAnomalies = computed(() => {
    if (!anomalyResult.value) return [];
    return anomalyResult.value.reports.filter(
      r => r.isAnomaly && !anomalyDismissed.value.has(r.sequenceId)
    );
  });

  const activeAnomalyCount = computed(() => activeAnomalies.value.length);

  function addSequence(id: string, name: string, data: string) {
    sequences.value.push({
      id,
      name,
      data: data.toUpperCase().replace(/[^ACGT]/g, ''),
      length: data.length
    });
  }

  function removeSequence(id: string) {
    sequences.value = sequences.value.filter(s => s.id !== id);
  }

  function runAlignment(seq1Id: string, seq2Id: string, algorithm: 'nw' | 'sw') {
    const s1 = sequences.value.find(s => s.id === seq1Id);
    const s2 = sequences.value.find(s => s.id === seq2Id);

    if (!s1 || !s2) return;

    currentAlgorithm.value = algorithm;

    if (algorithm === 'nw') {
      alignmentResult.value = needlemanWunsch(s1.data, s2.data);
    } else {
      alignmentResult.value = smithWaterman(s1.data, s2.data);
    }
  }

  function loadMockSequences() {
    sequences.value = [];
    for (const mock of MOCK_SEQUENCES) {
      addSequence(mock.id, mock.name, mock.data);
    }
    selectedSeq1.value = MOCK_SEQUENCES[0].id;
    selectedSeq2.value = MOCK_SEQUENCES[1].id;
  }

  function buildTree() {
    if (sequences.value.length < 2) return;

    const seqData = sequences.value.map(s => ({ name: s.name, data: s.data }));
    const distMatrix = calculateDistanceMatrix(seqData);
    const names = sequences.value.map(s => s.name);
    phyloTree.value = buildNJTree(distMatrix, names);
  }

  function analyzeGC(seqId: string, windowSize: number) {
    const seq = sequences.value.find(s => s.id === seqId);
    if (!seq) return;
    gcData.value = calculateGCContent(seq.data, windowSize);
  }

  function detectAnomalies() {
    if (sequences.value.length < 2) {
      anomalyResult.value = null;
      return;
    }
    isDetectingAnomalies.value = true;
    setTimeout(() => {
      const seqData = sequences.value.map(s => ({ id: s.id, name: s.name, data: s.data }));
      anomalyResult.value = runFullAnomalyDetection(seqData);
      isDetectingAnomalies.value = false;
    }, 100);
  }

  function dismissAnomaly(seqId: string) {
    anomalyDismissed.value.add(seqId);
  }

  function clearAnomalyDismissals() {
    anomalyDismissed.value.clear();
  }

  function getAnomaliesForSequence(seqId: string) {
    if (!anomalyResult.value) return [];
    const report = anomalyResult.value.reports.find(r => r.sequenceId === seqId);
    return report ? report.anomalies : [];
  }

  return {
    sequences,
    alignmentResult,
    currentAlgorithm,
    gcData,
    phyloTree,
    selectedSeq1,
    selectedSeq2,
    alignmentIdentity,
    alignmentScore,
    anomalyResult,
    isDetectingAnomalies,
    activeAnomalies,
    activeAnomalyCount,
    addSequence,
    removeSequence,
    runAlignment,
    loadMockSequences,
    buildTree,
    analyzeGC,
    detectAnomalies,
    dismissAnomaly,
    clearAnomalyDismissals,
    getAnomaliesForSequence
  };
});
