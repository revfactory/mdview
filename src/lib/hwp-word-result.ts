export type HwpWordWorkerResult =
  | { kind: 'ready'; bytes: ArrayBuffer; hasFallback: boolean }
  | { kind: 'complex-table' }
  | { kind: 'empty' }
  | { kind: 'limit' }
  | { kind: 'failed' };
