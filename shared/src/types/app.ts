export type AppSettingKey =
  | 'onboarding.completed'
  | 'onboarding.hints.search'
  | 'onboarding.hints.web'
  | 'imageEditing.showWarning'
  | 'updates.autoCheck'
  | 'updates.skippedVersion';

export interface UpdateInfo {
  version: string;
  downloadUrl: string;
}

export type UpdateCheckResult =
  | { status: 'available'; update: UpdateInfo }
  | { status: 'up-to-date' }
  | { status: 'itch' }
  | { status: 'error' };

export type EmbedderStatus =
  | { state: 'idle' }
  | { state: 'warming' }
  | { state: 'ready' }
  | { state: 'error'; message: string };
