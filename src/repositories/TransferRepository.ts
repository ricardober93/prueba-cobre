import type { ITransferRepository } from './ITransferRepository'
import type { Transfer, TransferStatus, ApiError } from '../types/transfer'
import axiosClient from '../http/axiosClient'

export class TransferRepository implements ITransferRepository {
  async getStatus(transferId: string): Promise<TransferStatus> {
    try {
      const { data } = await axiosClient.get<TransferStatus>(
        `/api/v1/transfers/${transferId}/status`
      )
      return data
    } catch (error) {
      throw error as ApiError
    }
  }

  async getTransfer(transferId: string): Promise<Transfer> {
    try {
      const { data } = await axiosClient.get<Transfer>(
        `/api/v1/transfers/${transferId}`
      )
      return data
    } catch (error) {
      throw error as ApiError
    }
  }

  async retryTransfer(transferId: string): Promise<{ queued: boolean; newAttempt: number }> {
    try {
      const { data } = await axiosClient.post<{ queued: boolean; newAttempt: number }>(
        `/api/v1/transfers/${transferId}/retry`
      )
      return data
    } catch (error) {
      throw error as ApiError
    }
  }
}