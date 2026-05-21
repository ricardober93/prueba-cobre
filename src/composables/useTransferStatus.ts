import { ref, computed, onUnmounted } from 'vue'
import type { TransferStatus, ApiError } from '../types/transfer'
import type { ITransferRepository } from '../repositories/ITransferRepository'
import { useTransferStore } from '../stores/transferStore'

type PendingStatus = Extract<TransferStatus, { status: 'pending' }>
type ProcessingStatus = Extract<TransferStatus, { status: 'processing' }>
type CompletedStatus = Extract<TransferStatus, { status: 'completed' }>
type FailedStatus = Extract<TransferStatus, { status: 'failed' }>

export function useTransferStatus(
  transferId: string,
  repository: ITransferRepository
) {
  const store = useTransferStore()

  const currentStatus = ref<TransferStatus | null>(null)
  const isPolling = ref(false)
  const isDegraded = ref(false)
  const error = ref<ApiError | null>(null)

  let consecutiveErrors = 0
  let intervalId: ReturnType<typeof setInterval> | null = null

  const isPending = computed(() => currentStatus.value?.status === 'pending')
  const isProcessing = computed(() => currentStatus.value?.status === 'processing')
  const isCompleted = computed(() => currentStatus.value?.status === 'completed')
  const isFailed = computed(() => currentStatus.value?.status === 'failed')

  const pendingData = computed<PendingStatus | null>(() =>
    isPending.value ? (currentStatus.value as PendingStatus) : null
  )
  const processingData = computed<ProcessingStatus | null>(() =>
    isProcessing.value ? (currentStatus.value as ProcessingStatus) : null
  )
  const completedData = computed<CompletedStatus | null>(() =>
    isCompleted.value ? (currentStatus.value as CompletedStatus) : null
  )
  const failedData = computed<FailedStatus | null>(() =>
    isFailed.value ? (currentStatus.value as FailedStatus) : null
  )

  async function fetchStatus(): Promise<void> {
    try {
      const status = await repository.getStatus(transferId)
      currentStatus.value = status
      consecutiveErrors = 0
      error.value = null
      store.appendStatusSnapshot(status)
      if (status.status === 'completed' || status.status === 'failed') {
        stopPolling()
      }
    } catch (err) {
      const apiError = err as ApiError
      error.value = apiError
      if (apiError.type === 'SERVICE_UNAVAILABLE') {
        consecutiveErrors++
        if (consecutiveErrors >= 3) {
          isDegraded.value = true
          stopPolling()
        }
      } else {
        consecutiveErrors = 0
      }
    }
  }

  function startPolling(): void {
    if (isPolling.value) return
    isPolling.value = true
    isDegraded.value = false
    consecutiveErrors = 0
    fetchStatus()
    intervalId = setInterval(fetchStatus, 4000)
  }

  function stopPolling(): void {
    if (intervalId !== null) {
      clearInterval(intervalId)
      intervalId = null
    }
    isPolling.value = false
  }

  onUnmounted(() => {
    stopPolling()
  })

  return {
    currentStatus,
    isPolling,
    isDegraded,
    error,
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
  }
}