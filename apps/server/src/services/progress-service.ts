import { EventEmitter } from 'events';
import { logger } from '../lib/logger.js';

export interface StepInfo {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  startedAt?: string;
  completedAt?: string;
  detail?: string;
}

export interface ProgressUpdate {
  jobId: string;
  status: string;
  percentage: number;
  timestamp: string;
  startedAt?: string;
  steps?: StepInfo[];
  result?: any;
}

class ProgressService extends EventEmitter {
  private jobs: Map<string, ProgressUpdate> = new Map();

  constructor() {
    super();
  }

  update(jobId: string, update: Partial<ProgressUpdate>) {
    if (!jobId) return;

    const current = this.jobs.get(jobId) || {
      jobId,
      status: 'Iniciando...',
      percentage: 0,
      timestamp: new Date().toISOString()
    };

    const next: ProgressUpdate = {
      ...current,
      ...update,
      timestamp: new Date().toISOString()
    };

    this.jobs.set(jobId, next);
    this.emit(`progress:${jobId}`, next);

    logger.info(`[progress_service] JOB ${jobId}: ${next.percentage}% - ${next.status}`);
  }

  complete(jobId: string, result: any, finalStatus = 'Concluído') {
    this.update(jobId, { status: finalStatus, percentage: 100, result });
    setTimeout(() => {
      this.jobs.delete(jobId);
    }, 60000);
  }

  getJob(jobId: string): ProgressUpdate | undefined {
    return this.jobs.get(jobId);
  }
}

export const progressService = new ProgressService();
