<template>
  <div class="widget">
    <section v-if="isLoading" class="card">
      <div class="skel-sm"></div>
      <div class="skel-xl"></div>
      <div class="skel-md"></div>
      <div class="progress-track"><div class="progress-fill skel-fill"></div></div>
      <div class="skel-md"></div>
      <div class="skel-sm"></div>
    </section>

    <template v-else-if="isDegraded">
      <div class="degraded-banner">
        <p class="degraded-title">Servicio temporalmente no disponible</p>
        <p class="degraded-sub">No pudimos actualizar el estado. Último dato conocido.</p>
      </div>
      <div v-if="store.lastKnownStatus" class="card faded">
        <div class="card-header">
          <div>
            <p class="amount">{{ store.displayAmount }}</p>
            <p class="currency">{{ store.activeTransfer?.currency }} · último estado conocido</p>
          </div>
          <span class="status-pill" :class="pillClass(store.lastKnownStatus.status)">
            <span class="dot" :class="dotClass(store.lastKnownStatus.status)"></span>
            {{ store.lastKnownStatus.status }}
          </span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" :class="fillClass(store.lastKnownStatus.status)"></div>
        </div>
      </div>
      <button class="retry-btn retry-amber" @click="handleRetry">
        Reintentar conexión
      </button>
    </template>

    <template v-else>
      <div class="card" :class="cardBorderClass">
        <div class="card-header">
          <div>
            <p class="amount" :class="{ 'amount-green': isCompleted }">{{ store.displayAmount }}</p>
            <p class="currency">{{ store.activeTransfer?.currency }}</p>
            <p class="recipient">{{ store.recipientLabel }}</p>
          </div>
          <span class="status-pill" :class="pillClass(currentStatus?.status ?? 'pending')">
            <span class="dot" :class="dotClass(currentStatus?.status ?? 'pending')"></span>
            {{ currentStatus?.status ?? '—' }}
          </span>
        </div>

        <div class="progress-track">
          <div class="progress-fill" :class="fillClass(currentStatus?.status ?? 'pending')"></div>
        </div>

        <template v-if="isPending && pendingData">
          <div class="meta-row"><span class="label">Creada</span><span class="value">{{ fmtTime(pendingData.createdAt) }}</span></div>
          <div class="meta-row" v-if="pendingData.estimatedAt"><span class="label">Estimado</span><span class="value">~{{ relativeTime(pendingData.estimatedAt) }}</span></div>
          <div class="meta-row"><span class="label">Aprobado por</span><span class="value">{{ store.activeTransfer?.initiatedBy ?? '—' }}</span></div>
        </template>

        <template v-if="isProcessing && processingData">
          <div class="meta-row"><span class="label">Intento</span><span class="value">{{ processingData.attempt }} / 3</span></div>
          <div class="meta-row" v-if="processingData.bankRef"><span class="label">Ref. banco</span><span class="value">{{ processingData.bankRef }}</span></div>
          <div class="meta-row"><span class="label">Iniciado</span><span class="value">{{ fmtTime(processingData.startedAt) }}</span></div>
        </template>

        <template v-if="isCompleted && completedData">
          <div class="meta-row"><span class="label">TX ID</span><span class="value value-green">{{ completedData.txId }}</span></div>
          <div class="meta-row"><span class="label">Confirmado</span><span class="value">{{ fmtTime(completedData.completedAt) }}</span></div>
          <div class="meta-row"><span class="label">Monto</span><span class="value">{{ completedData.currency }} {{ fmtNumber(completedData.amount) }}</span></div>
        </template>

        <template v-if="isFailed && failedData">
          <div class="meta-row"><span class="label">Razón</span><span class="value value-red">{{ failedData.reason }}</span></div>
          <div class="meta-row"><span class="label">Código</span><span class="value">{{ failedData.code }}</span></div>
          <button
            v-if="failedData.retryable"
            class="retry-btn"
            :disabled="store.isRetrying"
            @click="handleRetry"
          >
            {{ store.isRetrying ? 'Reintentando...' : 'Reintentar transferencia' }}
          </button>
        </template>
      </div>

      <div v-if="showHistory" class="card history-card">
        <h3 class="history-title">Historial</h3>
        <div
          v-for="snap in historyItems"
          :key="snap.recordedAt"
          class="timeline-item"
        >
          <span class="tl-dot" :class="dotClass(snap.status)"></span>
          <div>
            <p class="tl-text">{{ timelineText(snap) }}</p>
            <span class="tl-time">{{ fmtTime(snap.recordedAt) }}</span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { TransferRepository } from '../repositories/TransferRepository'
import { useTransferStatus } from '../composables/useTransferStatus'
import { useTransferStore } from '../stores/transferStore'
import type { TransferStatus } from '../types/transfer'

const props = defineProps<{ transferId: string }>()

const repository = new TransferRepository()
const store = useTransferStore()
const isLoading = ref(true)

const {
  currentStatus,
  isDegraded,
  isPending,
  isProcessing,
  isCompleted,
  isFailed,
  pendingData,
  processingData,
  completedData,
  failedData,
  startPolling,
  stopPolling,
} = useTransferStatus(props.transferId, repository)

onMounted(async () => {
  try {
    const transfer = await repository.getTransfer(props.transferId)
    store.setActiveTransfer(transfer)
  } finally {
    isLoading.value = false
  }
  startPolling()
})

const handleRetry = async () => {
  stopPolling()
  await store.triggerRetry(repository, props.transferId)
  startPolling()
}

const showHistory = computed(() =>
  !isLoading.value && !isDegraded.value && (store.statusHistory?.snapshots.length ?? 0) > 0
)

const historyItems = computed(() =>
  store.statusHistory?.snapshots.slice(-5) ?? []
)

const cardBorderClass = computed(() => {
  if (isCompleted.value) return 'card-border-green'
  if (isFailed.value) return 'card-border-red'
  return ''
})

function pillClass(status: TransferStatus['status']): string {
  return `sp-${status}`
}

function dotClass(status: TransferStatus['status']): string {
  return `dot-${status}`
}

function fillClass(status: TransferStatus['status']): string {
  return `pf-${status}`
}

function timelineText(snap: TransferStatus & { recordedAt: string }): string {
  switch (snap.status) {
    case 'pending':
      return 'Transferencia creada'
    case 'processing':
      return 'Enviada al banco destino'
    case 'completed':
      return 'Confirmada por banco destino'
    case 'failed':
      return `Rechazada — ${snap.reason}`
  }
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

function relativeTime(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now()
  const mins = Math.round(Math.abs(diff) / 60000)
  return `${mins} min`
}

function fmtNumber(n: number): string {
  return new Intl.NumberFormat('es-CO').format(n)
}
</script>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Sora:wght@400;500;600&display=swap');

.widget {
  --co-bg: #0A0F1E;
  --co-surface: #111827;
  --co-card: #1A2235;
  --co-border: #1E2D45;
  --co-green: #00D48A;
  --co-green-dim: #003D26;
  --co-amber: #F59E0B;
  --co-amber-dim: #3D2800;
  --co-red: #F87171;
  --co-red-dim: #3D0A0A;
  --co-blue: #60A5FA;
  --co-blue-dim: #0D2347;
  --co-gray: #6B7280;
  --co-gray-dim: #1A1F2B;
  --co-text: #F1F5F9;
  --co-muted: #64748B;
  --co-mono: 'IBM Plex Mono', monospace;
  --co-sans: 'Sora', sans-serif;
  font-family: var(--co-sans);
  color: var(--co-text);
}

.card {
  background: var(--co-card);
  border: 1px solid var(--co-border);
  border-radius: 12px;
  padding: 1.25rem;
  margin-bottom: 10px;
}

.card-border-green { border-color: #064E3B; }
.card-border-red { border-color: #7F1D1D; }

.faded { opacity: 0.7; }

.card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
}

.amount {
  font-size: 26px;
  font-weight: 600;
  font-family: var(--co-mono);
  color: var(--co-text);
  line-height: 1.2;
}

.amount-green { color: var(--co-green); }

.currency {
  font-size: 13px;
  color: var(--co-muted);
  margin-top: 4px;
}

.recipient {
  font-size: 13px;
  color: var(--co-muted);
  margin-top: 2px;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 500;
  font-family: var(--co-mono);
  flex-shrink: 0;
}

.sp-pending { background: var(--co-gray-dim); color: var(--co-gray); border: 1px solid #374151; }
.sp-processing { background: var(--co-amber-dim); color: var(--co-amber); border: 1px solid #78350F; }
.sp-completed { background: var(--co-green-dim); color: var(--co-green); border: 1px solid #064E3B; }
.sp-failed { background: var(--co-red-dim); color: var(--co-red); border: 1px solid #7F1D1D; }

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.dot-pending { background: var(--co-gray); }
.dot-processing { background: var(--co-amber); animation: pulse 1.5s infinite; }
.dot-completed { background: var(--co-green); }
.dot-failed { background: var(--co-red); }

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

.progress-track {
  height: 3px;
  background: var(--co-border);
  border-radius: 2px;
  margin: 12px 0;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 0.5s;
}

.pf-pending { width: 8%; background: var(--co-gray); }
.pf-processing { width: 55%; background: var(--co-amber); }
.pf-completed { width: 100%; background: var(--co-green); }
.pf-failed { width: 55%; background: var(--co-red); }

.skel-fill { width: 20%; background: var(--co-border); }

.meta-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 7px 0;
  border-bottom: 1px solid var(--co-border);
}

.meta-row:last-child { border-bottom: none; }

.label {
  font-size: 12px;
  color: var(--co-muted);
}

.value {
  font-size: 12px;
  color: var(--co-text);
  font-family: var(--co-mono);
}

.value-green { color: var(--co-green); }
.value-red { color: var(--co-red); }

.retry-btn {
  width: 100%;
  padding: 10px;
  background: transparent;
  border: 1px solid var(--co-red);
  color: var(--co-red);
  border-radius: 8px;
  font-size: 13px;
  font-family: var(--co-sans);
  cursor: pointer;
  margin-top: 10px;
  font-weight: 500;
  transition: background 0.15s;
}

.retry-btn:hover:not(:disabled) { background: var(--co-red-dim); }
.retry-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.retry-amber {
  border-color: var(--co-amber);
  color: var(--co-amber);
}

.retry-amber:hover { background: var(--co-amber-dim); }

.degraded-banner {
  background: var(--co-amber-dim);
  border: 1px solid var(--co-amber);
  border-radius: 8px;
  padding: 10px 12px;
  margin-bottom: 10px;
}

.degraded-title {
  font-size: 13px;
  color: var(--co-amber);
  font-weight: 500;
}

.degraded-sub {
  font-size: 12px;
  color: #92400E;
  margin-top: 3px;
}

.skel-sm, .skel-md, .skel-xl {
  height: 12px;
  background: var(--co-border);
  border-radius: 4px;
  margin-bottom: 8px;
}

.skel-sm { width: 35%; }
.skel-md { width: 55%; }
.skel-xl { width: 70%; height: 28px; margin: 10px 0; }

.history-card { padding-top: 1rem; }

.history-title {
  font-size: 11px;
  font-weight: 500;
  color: var(--co-muted);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 10px;
}

.timeline-item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 7px 0;
  border-bottom: 1px solid var(--co-border);
}

.timeline-item:last-child { border-bottom: none; }

.tl-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  margin-top: 4px;
}

.tl-text {
  font-size: 12px;
  color: var(--co-text);
}

.tl-time {
  font-size: 11px;
  color: var(--co-muted);
}
</style>