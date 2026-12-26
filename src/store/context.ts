import type { TemporalState } from 'zundo';
import type { EngineState } from './types';
import type { StoreApi } from 'zustand';

type HistorySnapshot = Pick<EngineState,
  'objects' | 'environment' | 'gameplaySettings' | 'tracks' | 'timelineOwner' | 'timelineDrafts' | 'maxFrames'
>;

// Actions share one middleware-wrapped store. Resolve history and defaults only after creation.
export interface SliceContext {
  set: (update: Partial<EngineState> | ((state: EngineState) => Partial<EngineState>)) => void;
  get: StoreApi<EngineState>['getState'];
  initial: StoreApi<EngineState>['getInitialState'];
  history: () => StoreApi<TemporalState<HistorySnapshot>>;
}
