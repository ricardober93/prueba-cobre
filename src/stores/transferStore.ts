import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import type { Transfer, TransferStatus, TransferStatusHistory } from '../types/transfer'
import type { ITransferRepository } from '../repositories/ITransferRepository'

export const useTransferStore = defineStore('transfer', () => {
  const activeTransfer = ref<Transfer | null>(null)
  const statusHistory = ref<TransferStatusHistory | null>(null)
  const isRetrying = ref(false)

  const displayAmount = computed(() => {
    if (!activeTransfer.value) return ''
    const { amount, currency } = activeTransfer.value
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  })

  const recipientLabel = computed(() => {
    if (!activeTransfer.value) return ''
    const t = activeTransfer.value
    return `${t.bankName} · ${t.recipientAccount} · ${t.recipientName}`
  })

  const lastKnownStatus = computed<TransferStatus | null>(() => {
    const snapshots = statusHistory.value?.snapshots
    if (!snapshots || snapshots.length === 0) return null
    const last = snapshots[snapshots.length - 1]
    const { recordedAt: _, ...status } = last
    return status as TransferStatus
  })

  function setActiveTransfer(transfer: Transfer): void {
    activeTransfer.value = transfer
    statusHistory.value = {
      transferId: transfer.id,
      snapshots: [{ ...transfer.currentStatus, recordedAt: new Date().toISOString() }],
    }
  }

  function appendStatusSnapshot(status: TransferStatus): void {
    if (!statusHistory.value) return
    const snapshots = statusHistory.value.snapshots
    const lastStatus = snapshots.length > 0 ? snapshots[snapshots.length - 1].status : null
    if (lastStatus === status.status) return
    statusHistory.value = {
      ...statusHistory.value,
      snapshots: [...snapshots, { ...status, recordedAt: new Date().toISOString() }],
    }
  }

  async function triggerRetry(repository: ITransferRepository, transferId: string): Promise<void> {
    isRetrying.value = true
    try {
      await repository.retryTransfer(transferId)
    } finally {
      isRetrying.value = false
    }
  }

  return {
    activeTransfer,
    statusHistory,
    isRetrying,
    displayAmount,
    recipientLabel,
    lastKnownStatus,
    setActiveTransfer,
    appendStatusSnapshot,
    triggerRetry,
  }
})