export interface PickedFileResult {
  fullPath: string;
  dir: string;
  fileName: string;
}

export interface PickedLaunchTarget {
  launchTarget: string;
  file: File | null;
}

export interface DesktopDialogBridge {
  readonly isNative: boolean;
  pickLaunchTarget: () => Promise<string | null>;
  pickLaunchTargetWithFile?: () => Promise<PickedLaunchTarget | null>;
  pickSaveFile: () => Promise<PickedFileResult | null>;
  pickFolder: (initialPath?: string) => Promise<string | null>;
  listShortcutFilesInFolder?: (folderPath: string) => Promise<string[]>;
}
