import { create } from 'zustand';
import type { UpdateInfo } from 'shared';

interface UpdateStore {
  update: UpdateInfo | null;
  /** True once the user has seen the update in Settings, so the corner notice stays away. */
  noticeDismissed: boolean;
  setUpdate: (update: UpdateInfo | null) => void;
  dismissNotice: () => void;
}

export const useUpdateStore = create<UpdateStore>((set) => ({
  update: null,
  noticeDismissed: false,
  setUpdate: (update) => set({ update }),
  dismissNotice: () => set({ noticeDismissed: true }),
}));
