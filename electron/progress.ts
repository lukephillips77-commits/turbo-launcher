export type ProgressPhase =
  | 'idle'
  | 'java'
  | 'minecraft'
  | 'forge'
  | 'mod'
  | 'launch'
  | 'done'
  | 'error'

export interface ProgressEvent {
  phase: ProgressPhase
  percent: number
  message: string
  detail?: string
}

export type ProgressEmitter = (event: ProgressEvent) => void

export function makeProgress(emit: ProgressEmitter) {
  return (phase: ProgressPhase, percent: number, message: string, detail?: string) => {
    emit({
      phase,
      percent: Math.max(0, Math.min(100, Math.round(percent))),
      message,
      detail,
    })
  }
}
