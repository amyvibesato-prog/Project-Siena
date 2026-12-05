export interface DesktopThemeBridge {
  readonly isNative: boolean;
  getSystemAccentColor: () => Promise<string | null>;
  onSystemAccentColorChanged: (listener: (hex: string) => void) => () => void;
}
