export interface PickedFileResult {
  fullPath: string;
  dir: string;
  fileName: string;
}

export interface DesktopDialogBridge {
  readonly isNative: boolean;
  pickLaunchTarget: () => Promise<string | null>;
  pickSaveFile: () => Promise<PickedFileResult | null>;
  pickFolder: (initialPath?: string) => Promise<string | null>;
}
