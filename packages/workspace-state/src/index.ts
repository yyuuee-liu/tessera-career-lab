export { applyWorkspaceAction } from './reducer';
export type { ReduceResult, WorkspaceActionInput } from './reducer';
export { createWorkspaceStore } from './store';
export type {
  MutationMeta,
  MutationRecord,
  WorkspaceStore,
  WorkspaceStoreState,
} from './store';
export {
  WORKSPACE_STORAGE_KEY,
  loadWorkspace,
  saveWorkspace,
} from './persistence';
export { startSurfaceSync } from './surface-sync';
export type {
  StartSurfaceSyncOptions,
  SurfaceBinding,
  SurfaceDataModel,
  SurfaceSyncHandle,
  SyncDirection,
  SyncEvent,
} from './surface-sync';
export {
  getStageView,
  getStageViews,
  isCurrentSurfaceEpoch,
  stageHasInput,
  stageHint,
} from './stage';
export type { StageStatus, StageView } from './stage';
export { ActionQueue } from './action-queue';
export { applyRoutedIntent } from './intent';
