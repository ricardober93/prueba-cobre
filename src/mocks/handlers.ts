import { http, HttpResponse } from 'msw'
import type { Transfer, TransferStatus } from '../types/transfer'

const TRANSFER_ID = 'TRF-2024-00441'

let callCount = 0
let degradedMode = false

const statusSequence: TransferStatus[] = [
  {
    status: 'pending',
    createdAt: new Date().toISOString(),
    estimatedAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  },
  {
    status: 'processing',
    startedAt: new Date().toISOString(),
    attempt: 1,
    bankRef: 'BCO-2024-88821',
  },
  {
    status: 'processing',
    startedAt: new Date().toISOString(),
    attempt: 2,
    bankRef: 'BCO-2024-88822',
  },
  {
    status: 'failed',
    failedAt: new Date().toISOString(),
    reason: 'Fondos insuficientes en la cuenta origen',
    code: 'INSUFFICIENT_FUNDS',
    retryable: true,
  },
  {
    status: 'processing',
    startedAt: new Date().toISOString(),
    attempt: 3,
    bankRef: 'BCO-2024-88823',
  },
  {
    status: 'completed',
    completedAt: new Date().toISOString(),
    txId: 'TXN-2024-00441-CO',
    amount: 4500000,
    currency: 'COP',
  },
]

const mockTransfer: Transfer = {
  id: TRANSFER_ID,
  recipientName: 'Distribuciones Pérez S.A.S',
  recipientAccount: '****3421',
  bankName: 'Bancolombia',
  amount: 4500000,
  currency: 'COP',
  initiatedBy: 'Carlos Mendoza',
  currentStatus: statusSequence[0],
}

export const handlers = [
  http.post('/api/v1/_mock/toggle-degraded', () => {
    degradedMode = !degradedMode
    return HttpResponse.json({ degradedMode })
  }),

  http.get('/api/v1/transfers/:transferId/status', ({ params }) => {
    if (degradedMode) {
      return HttpResponse.json(
        { error: 'SERVICE_UNAVAILABLE', retryAfter: 30 },
        { status: 503 }
      )
    }
    if (params.transferId !== TRANSFER_ID) {
      return HttpResponse.json({ error: 'TRANSFER_NOT_FOUND' }, { status: 404 })
    }
    const idx = Math.min(callCount, statusSequence.length - 1)
    callCount++
    return HttpResponse.json(statusSequence[idx])
  }),

  http.get('/api/v1/transfers/:transferId', ({ params }) => {
    if (params.transferId !== TRANSFER_ID) {
      return HttpResponse.json({ error: 'TRANSFER_NOT_FOUND' }, { status: 404 })
    }
    return HttpResponse.json(mockTransfer)
  }),

  http.post('/api/v1/transfers/:transferId/retry', ({ params }) => {
    if (params.transferId !== TRANSFER_ID) {
      return HttpResponse.json({ error: 'TRANSFER_NOT_FOUND' }, { status: 404 })
    }
    callCount = 4
    return HttpResponse.json({ queued: true, newAttempt: 3 }, { status: 202 })
  }),
]