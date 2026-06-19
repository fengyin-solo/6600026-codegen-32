<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useSequenceStore } from './store/sequence';
import AlignmentView from './components/AlignmentView.vue';
import PhyloTree from './components/PhyloTree.vue';
import GCChart from './components/GCChart.vue';

const store = useSequenceStore();
const gcSeqId = ref('');
const gcWindowSize = ref(50);
const newSeqName = ref('');
const newSeqData = ref('');
const isBuildingTree = ref(false);
const showAnomalyPanel = ref(true);
const expandedAnomalies = ref<Set<string>>(new Set());

onMounted(() => {
  store.loadMockSequences();
  if (store.sequences.length > 0) {
    gcSeqId.value = store.sequences[0].id;
  }
  setTimeout(() => {
    store.detectAnomalies();
  }, 500);
});

function handleRunAlignment() {
  if (!store.selectedSeq1 || !store.selectedSeq2) return;
  if (store.selectedSeq1 === store.selectedSeq2) {
    alert('请选择两个不同的序列');
    return;
  }
  store.runAlignment(store.selectedSeq1, store.selectedSeq2, store.currentAlgorithm);
}

function handleAnalyzeGC() {
  if (!gcSeqId.value) return;
  store.analyzeGC(gcSeqId.value, gcWindowSize.value);
}

function handleBuildTree() {
  if (store.sequences.length < 2) {
    alert('至少需要2条序列');
    return;
  }
  isBuildingTree.value = true;
  setTimeout(() => {
    store.buildTree();
    isBuildingTree.value = false;
  }, 100);
}

function handleAddSequence() {
  if (!newSeqName.value.trim() || !newSeqData.value.trim()) return;
  const id = 'custom-' + Date.now();
  store.addSequence(id, newSeqName.value.trim(), newSeqData.value.trim());
  newSeqName.value = '';
  newSeqData.value = '';
}

function handleLoadMock() {
  store.loadMockSequences();
  gcSeqId.value = store.sequences[0]?.id || '';
  store.clearAnomalyDismissals();
  setTimeout(() => store.detectAnomalies(), 200);
}

function handleAddSequence() {
  if (!newSeqName.value.trim() || !newSeqData.value.trim()) return;
  const id = 'custom-' + Date.now();
  store.addSequence(id, newSeqName.value.trim(), newSeqData.value.trim());
  newSeqName.value = '';
  newSeqData.value = '';
  store.detectAnomalies();
}

function toggleAnomalyExpand(seqId: string) {
  if (expandedAnomalies.value.has(seqId)) {
    expandedAnomalies.value.delete(seqId);
  } else {
    expandedAnomalies.value.add(seqId);
  }
}

function getAnomalyTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    length_outlier: '序列长度异常',
    gc_content_outlier: 'GC含量异常',
    distance_outlier: '遗传距离异常',
    base_composition_anomaly: '碱基组成异常',
    ambiguous_bases: '非标准碱基',
    high_gap_density: '高间隙密度'
  };
  return labels[type] || type;
}

function getSeverityColor(severity: string): string {
  const colors: Record<string, string> = {
    high: 'text-red-400 bg-red-900/40 border-red-700',
    medium: 'text-yellow-400 bg-yellow-900/40 border-yellow-700',
    low: 'text-blue-400 bg-blue-900/40 border-blue-700'
  };
  return colors[severity] || 'text-gray-400 bg-gray-800 border-gray-600';
}

function getSeverityBadge(severity: string): string {
  const badges: Record<string, string> = {
    high: '🔴',
    medium: '🟡',
    low: '🔵'
  };
  return badges[severity] || '⚪';
}
</script>

<template>
  <div class="min-h-screen bg-gray-900 text-gray-100">
    <!-- Header -->
    <header class="px-6 py-3 bg-gray-800 border-b border-gray-700 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <div class="w-8 h-8 bg-emerald-600 rounded-lg flex items-center justify-center">
          <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
          </svg>
        </div>
        <h1 class="text-lg font-bold">基因序列比对与进化树可视化</h1>
      </div>
      <div class="flex items-center gap-2">
        <div v-if="store.activeAnomalyCount > 0" class="flex items-center gap-1.5 px-3 py-1 bg-red-900/50 border border-red-700 rounded text-sm">
          <span class="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
          <span class="text-red-300 font-medium">{{ store.activeAnomalyCount }} 条异常</span>
        </div>
        <button
          @click="store.detectAnomalies"
          :disabled="store.isDetectingAnomalies || store.sequences.length < 2"
          class="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-sm rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {{ store.isDetectingAnomalies ? '检测中...' : '🔍 异常检测' }}
        </button>
        <button
          @click="handleLoadMock"
          class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm rounded transition-colors"
        >
          加载示例序列
        </button>
      </div>
    </header>

    <div class="p-4 space-y-4">
      <!-- Sequence List Panel -->
      <section class="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
        <div class="px-4 py-2 bg-gray-800 border-b border-gray-700 flex items-center justify-between">
          <h2 class="text-sm font-semibold text-gray-300">序列列表</h2>
          <span class="text-xs text-gray-500">{{ store.sequences.length }} 条序列</span>
        </div>

        <!-- Add sequence form -->
        <div class="px-4 py-2 bg-gray-850 border-b border-gray-700 flex items-center gap-2" style="background-color: #1a2234;">
          <input
            v-model="newSeqName"
            type="text"
            placeholder="序列名称"
            class="px-3 py-1.5 bg-gray-900 border border-gray-600 rounded text-gray-100 text-sm placeholder-gray-500 focus:outline-none focus:border-emerald-500 w-48"
          />
          <input
            v-model="newSeqData"
            type="text"
            placeholder="序列数据 (ACGT...)"
            class="flex-1 px-3 py-1.5 bg-gray-900 border border-gray-600 rounded text-gray-100 text-sm placeholder-gray-500 focus:outline-none focus:border-emerald-500 font-mono"
          />
          <button
            @click="handleAddSequence"
            class="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm rounded transition-colors border border-gray-600"
          >
            添加
          </button>
        </div>

        <!-- Sequence table -->
        <div class="max-h-48 overflow-auto">
          <table class="w-full text-sm">
            <thead class="bg-gray-800 sticky top-0">
              <tr class="text-gray-400 text-left">
                <th class="px-4 py-1.5 font-medium">ID</th>
                <th class="px-4 py-1.5 font-medium">名称</th>
                <th class="px-4 py-1.5 font-medium w-20">长度</th>
                <th class="px-4 py-1.5 font-medium w-16">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr 
                v-for="seq in store.sequences" 
                :key="seq.id" 
                class="border-t border-gray-700 hover:bg-gray-800/50 transition-colors"
                :class="{
                  'bg-red-900/20': store.getAnomaliesForSequence(seq.id).some(a => a.severity === 'high'),
                  'bg-yellow-900/15': store.getAnomaliesForSequence(seq.id).length > 0 && !store.getAnomaliesForSequence(seq.id).some(a => a.severity === 'high')
                }"
              >
                <td class="px-4 py-1.5 text-cyan-400 font-mono text-xs">{{ seq.id }}</td>
                <td class="px-4 py-1.5 text-gray-200 flex items-center gap-2">
                  <span v-if="store.getAnomaliesForSequence(seq.id).length > 0" class="inline-flex items-center gap-0.5">
                    <span 
                      v-for="(s, i) in [...new Set(store.getAnomaliesForSequence(seq.id).map(a => a.severity))].slice(0, 2)" 
                      :key="i"
                    >{{ getSeverityBadge(s) }}</span>
                  </span>
                  <span>{{ seq.name }}</span>
                  <span 
                    v-if="store.getAnomaliesForSequence(seq.id).length > 0"
                    class="text-xs px-1.5 py-0.5 rounded-full bg-gray-900 text-gray-400"
                    :title="store.getAnomaliesForSequence(seq.id).map(a => getAnomalyTypeLabel(a.type)).join(', ')"
                  >
                    {{ store.getAnomaliesForSequence(seq.id).length }}项异常
                  </span>
                </td>
                <td class="px-4 py-1.5 text-gray-400">{{ seq.data.length }} bp</td>
                <td class="px-4 py-1.5 flex items-center gap-2">
                  <button
                    v-if="store.getAnomaliesForSequence(seq.id).length > 0"
                    @click="toggleAnomalyExpand(seq.id); showAnomalyPanel = true;"
                    class="text-amber-400 hover:text-amber-300 text-xs"
                    title="查看异常详情"
                  >
                    查看
                  </button>
                  <button
                    @click="store.removeSequence(seq.id)"
                    class="text-red-400 hover:text-red-300 text-xs"
                  >
                    删除
                  </button>
                </td>
              </tr>
              <tr v-if="store.sequences.length === 0">
                <td colspan="4" class="px-4 py-6 text-center text-gray-500 text-sm">
                  暂无序列 — 点击"加载示例序列"添加
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Anomaly Detection Alert Panel -->
      <section 
        v-if="store.anomalyResult && (showAnomalyPanel || store.activeAnomalyCount > 0)"
        class="rounded-lg border overflow-hidden"
        :class="store.activeAnomalyCount > 0 ? 'bg-gradient-to-br from-red-950/50 to-gray-800 border-red-800' : 'bg-gray-800 border-gray-700'"
      >
        <div 
          class="px-4 py-2 border-b flex items-center justify-between cursor-pointer"
          :class="store.activeAnomalyCount > 0 ? 'bg-red-950/50 border-red-900' : 'bg-gray-800 border-gray-700'"
          @click="showAnomalyPanel = !showAnomalyPanel"
        >
          <div class="flex items-center gap-3">
            <span class="text-lg">{{ store.activeAnomalyCount > 0 ? '⚠️' : '✅' }}</span>
            <h2 class="text-sm font-semibold" :class="store.activeAnomalyCount > 0 ? 'text-red-300' : 'text-gray-300'">
              异常样本自动检测报告
            </h2>
            <span 
              v-if="store.activeAnomalyCount > 0"
              class="px-2 py-0.5 text-xs font-bold rounded-full bg-red-600 text-white"
            >
              {{ store.activeAnomalyCount }}/{{ store.anomalyResult.totalSequences }}
            </span>
            <span v-else class="px-2 py-0.5 text-xs font-bold rounded-full bg-emerald-600 text-white">
              全部正常
            </span>
          </div>
          <div class="flex items-center gap-2">
            <span v-if="store.anomalyResult.summary" class="text-xs text-gray-500">
              均值长度 {{ store.anomalyResult.summary.avgLength }}bp | 均值GC {{ store.anomalyResult.summary.avgGC }}% | 平均距离 {{ store.anomalyResult.summary.avgDistance }}
            </span>
            <span class="text-xs text-gray-500">
              {{ new Date(store.anomalyResult.detectionTime).toLocaleTimeString() }}
            </span>
            <svg 
              class="w-4 h-4 text-gray-400 transition-transform" 
              :class="{ 'rotate-180': !showAnomalyPanel }"
              fill="none" stroke="currentColor" viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>

        <div v-if="showAnomalyPanel" class="p-4">
          <div v-if="store.activeAnomalies.length === 0" class="text-center py-8">
            <div class="text-5xl mb-3">🎉</div>
            <div class="text-gray-300 font-medium mb-1">所有序列均在正常范围内</div>
            <div class="text-gray-500 text-sm">未检测到明显偏离群体的异常样本</div>
          </div>

          <div v-else class="space-y-3">
            <div 
              v-for="report in store.activeAnomalies" 
              :key="report.sequenceId"
              class="rounded-lg border bg-gray-900/50 overflow-hidden"
              :class="report.anomalies.some(a => a.severity === 'high') ? 'border-red-800' : report.anomalies.some(a => a.severity === 'medium') ? 'border-yellow-800' : 'border-blue-800'"
            >
              <div 
                class="px-4 py-2.5 bg-gray-900 flex items-center justify-between cursor-pointer border-b border-gray-800"
                @click="toggleAnomalyExpand(report.sequenceId)"
              >
                <div class="flex items-center gap-3">
                  <div class="flex items-center gap-1">
                    <span 
                      v-for="(a, idx) in [...new Set(report.anomalies.map(x => x.severity))].slice(0, 3)" 
                      :key="idx"
                    >{{ getSeverityBadge(a) }}</span>
                  </div>
                  <span class="font-medium text-gray-200">{{ report.sequenceName }}</span>
                  <span class="text-xs px-2 py-0.5 rounded bg-gray-800 text-gray-400 font-mono">{{ report.sequenceId }}</span>
                </div>
                <div class="flex items-center gap-3">
                  <div class="text-right">
                    <div class="text-xs text-gray-500">异常评分</div>
                    <div 
                      class="font-mono font-bold text-sm"
                      :class="report.overallScore >= 6 ? 'text-red-400' : report.overallScore >= 3 ? 'text-yellow-400' : 'text-blue-400'"
                    >
                      {{ report.overallScore.toFixed(2) }}
                    </div>
                  </div>
                  <div class="flex items-center gap-1">
                    <span 
                      class="px-2 py-0.5 text-xs rounded-full bg-gray-800 text-gray-400"
                    >{{ report.anomalies.length }}项</span>
                    <button
                      @click.stop="store.dismissAnomaly(report.sequenceId)"
                      class="p-1 hover:bg-gray-700 rounded text-gray-500 hover:text-gray-300 transition-colors"
                      title="忽略此异常"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                    <svg 
                      class="w-4 h-4 text-gray-500 transition-transform" 
                      :class="{ 'rotate-90': expandedAnomalies.has(report.sequenceId) }"
                      fill="none" stroke="currentColor" viewBox="0 0 24 24"
                    >
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
              </div>

              <div v-if="expandedAnomalies.has(report.sequenceId)" class="p-4 space-y-2 bg-gray-950/50">
                <div 
                  v-for="(anomaly, idx) in report.anomalies" 
                  :key="idx"
                  class="rounded-lg border p-3"
                  :class="getSeverityColor(anomaly.severity)"
                >
                  <div class="flex items-start justify-between gap-4">
                    <div class="flex-1">
                      <div class="flex items-center gap-2 mb-1">
                        <span>{{ getSeverityBadge(anomaly.severity) }}</span>
                        <span class="font-semibold">{{ getAnomalyTypeLabel(anomaly.type) }}</span>
                        <span class="text-xs px-2 py-0.5 rounded-full bg-black/30 uppercase tracking-wide">
                          {{ anomaly.severity }}
                        </span>
                      </div>
                      <div class="text-sm opacity-90">{{ anomaly.message }}</div>
                    </div>
                    <div v-if="anomaly.zScore !== undefined" class="text-right flex-shrink-0">
                      <div class="text-xs opacity-70 mb-0.5">Z-Score</div>
                      <div class="font-mono font-bold">{{ anomaly.zScore.toFixed(2) }}σ</div>
                    </div>
                  </div>
                  <div class="mt-2 pt-2 border-t border-current/20 flex items-center gap-4 text-xs">
                    <div>
                      <span class="opacity-70">检测值: </span>
                      <span class="font-mono font-semibold">
                        {{ anomaly.type === 'length_outlier' ? anomaly.metric + 'bp' : anomaly.type === 'gc_content_outlier' ? anomaly.metric + '%' : anomaly.type === 'ambiguous_bases' ? anomaly.metric + '%' : anomaly.metric.toFixed(4) }}
                      </span>
                    </div>
                    <div>
                      <span class="opacity-70">阈值: </span>
                      <span class="font-mono">
                        {{ anomaly.type === 'length_outlier' ? '±' + Math.round(anomaly.threshold) + 'bp' : anomaly.type === 'gc_content_outlier' ? anomaly.threshold.toFixed(1) + '%' : anomaly.type === 'ambiguous_bases' ? anomaly.threshold + '%' : anomaly.threshold.toFixed(4) }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div v-if="store.anomalyResult.anomalyCount !== store.activeAnomalyCount" class="mt-4 pt-3 border-t border-gray-700">
            <button
              @click="store.clearAnomalyDismissals(); store.detectAnomalies()"
              class="text-sm text-gray-400 hover:text-cyan-400 transition-colors flex items-center gap-1"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              恢复已忽略的 {{ store.anomalyResult.anomalyCount - store.activeAnomalyCount }} 条异常并重新检测
            </button>
          </div>
        </div>
      </section>

      <!-- Middle Row: Alignment + GC Content -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <!-- Alignment Section -->
        <section class="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
          <div class="px-4 py-2 bg-gray-800 border-b border-gray-700">
            <h2 class="text-sm font-semibold text-gray-300">序列比对</h2>
          </div>
          <div class="p-4 space-y-3">
            <!-- Controls -->
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs text-gray-400 mb-1">序列 1</label>
                <select
                  v-model="store.selectedSeq1"
                  class="w-full px-3 py-1.5 bg-gray-900 border border-gray-600 rounded text-gray-100 text-sm focus:outline-none focus:border-emerald-500"
                >
                  <option value="" disabled>选择序列</option>
                  <option v-for="seq in store.sequences" :key="seq.id" :value="seq.id">
                    {{ seq.name }}
                  </option>
                </select>
              </div>
              <div>
                <label class="block text-xs text-gray-400 mb-1">序列 2</label>
                <select
                  v-model="store.selectedSeq2"
                  class="w-full px-3 py-1.5 bg-gray-900 border border-gray-600 rounded text-gray-100 text-sm focus:outline-none focus:border-emerald-500"
                >
                  <option value="" disabled>选择序列</option>
                  <option v-for="seq in store.sequences" :key="seq.id" :value="seq.id">
                    {{ seq.name }}
                  </option>
                </select>
              </div>
            </div>

            <div class="flex items-center gap-4">
              <label class="flex items-center gap-2 text-sm cursor-pointer">
                <input type="radio" v-model="store.currentAlgorithm" value="nw" class="accent-emerald-500" />
                <span class="text-gray-300">Needleman-Wunsch (全局)</span>
              </label>
              <label class="flex items-center gap-2 text-sm cursor-pointer">
                <input type="radio" v-model="store.currentAlgorithm" value="sw" class="accent-emerald-500" />
                <span class="text-gray-300">Smith-Waterman (局部)</span>
              </label>
              <button
                @click="handleRunAlignment"
                class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm rounded transition-colors ml-auto"
              >
                运行比对
              </button>
            </div>

            <!-- Alignment Result -->
            <AlignmentView :result="store.alignmentResult" />
          </div>
        </section>

        <!-- GC Content Section -->
        <section class="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
          <div class="px-4 py-2 bg-gray-800 border-b border-gray-700">
            <h2 class="text-sm font-semibold text-gray-300">GC含量分析</h2>
          </div>
          <div class="p-4 space-y-3">
            <div class="flex items-center gap-3">
              <div class="flex-1">
                <label class="block text-xs text-gray-400 mb-1">选择序列</label>
                <select
                  v-model="gcSeqId"
                  class="w-full px-3 py-1.5 bg-gray-900 border border-gray-600 rounded text-gray-100 text-sm focus:outline-none focus:border-emerald-500"
                >
                  <option value="" disabled>选择序列</option>
                  <option v-for="seq in store.sequences" :key="seq.id" :value="seq.id">
                    {{ seq.name }}
                  </option>
                </select>
              </div>
              <div class="flex-1">
                <label class="block text-xs text-gray-400 mb-1">
                  窗口大小: <span class="text-cyan-400">{{ gcWindowSize }}</span> bp
                </label>
                <input
                  v-model.number="gcWindowSize"
                  type="range"
                  min="10"
                  max="100"
                  step="5"
                  class="w-full accent-emerald-500"
                />
              </div>
              <button
                @click="handleAnalyzeGC"
                class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm rounded transition-colors self-end"
              >
                分析
              </button>
            </div>

            <!-- GC Chart -->
            <GCChart :data="store.gcData" />
          </div>
        </section>
      </div>

      <!-- Phylogenetic Tree Section -->
      <section class="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
        <div class="px-4 py-2 bg-gray-800 border-b border-gray-700 flex items-center justify-between">
          <h2 class="text-sm font-semibold text-gray-300">系统发育树</h2>
          <button
            @click="handleBuildTree"
            :disabled="isBuildingTree || store.sequences.length < 2"
            class="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-sm rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {{ isBuildingTree ? '构建中...' : '构建进化树' }}
          </button>
        </div>
        <div class="p-4">
          <PhyloTree :tree="store.phyloTree" />
        </div>
      </section>
    </div>
  </div>
</template>
