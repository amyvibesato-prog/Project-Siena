import type {
  DesktopDialogBridge,
  PickedFileResult,
  PickedLaunchTarget,
} from '../types/dialogs';
import { resolveDesktopFilePath, splitFilePath } from '../utils/launchTarget';

function openBrowserFilePicker(accept?: string): Promise<File | null> {
  if (typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) {
      input.accept = accept;
    }
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.opacity = '0';

    let settled = false;
    const cleanup = () => {
      input.removeEventListener('change', handleChange);
      input.removeEventListener('cancel', handleCancel);
      window.removeEventListener('focus', handleWindowFocus);
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(file);
    };

    const handleChange = () => {
      const picked = input.files?.[0] ?? null;
      finish(picked);
    };

    const handleCancel = () => {
      finish(null);
    };

    const handleWindowFocus = () => {
      window.setTimeout(() => {
        if (!settled) {
          const picked = input.files?.[0] ?? null;
          finish(picked);
        }
      }, 300);
    };

    input.addEventListener('change', handleChange);
    input.addEventListener('cancel', handleCancel);
    window.addEventListener('focus', handleWindowFocus, { once: true });

    document.body.appendChild(input);
    input.click();
  });
}

function getNativeDialogBridge(): DesktopDialogBridge | null {
  if (typeof window !== 'undefined' && window.sienaDesktop?.dialogs) {
    return window.sienaDesktop.dialogs;
  }
  return null;
}

export function createDialogAdapter(): DesktopDialogBridge {
  return {
    get isNative(): boolean {
      const native = getNativeDialogBridge();
      return native ? native.isNative : false;
    },

    async pickLaunchTarget(): Promise<string | null> {
      const result = await this.pickLaunchTargetWithFile?.();
      return result?.launchTarget ?? null;
    },

    async pickLaunchTargetWithFile(): Promise<PickedLaunchTarget | null> {
      const native = getNativeDialogBridge();
      if (native) {
        if (native.pickLaunchTargetWithFile) {
          return native.pickLaunchTargetWithFile();
        }
        const nativePath = await native.pickLaunchTarget();
        return nativePath ? { launchTarget: nativePath, file: null } : null;
      }
      const file = await openBrowserFilePicker('.lnk,.exe,.url');
      if (!file) {
        return null;
      }
      const launchTarget = resolveDesktopFilePath(file);
      if (!launchTarget) {
        return null;
      }
      return { launchTarget, file };
    },

    async pickSaveFile(): Promise<PickedFileResult | null> {
      const native = getNativeDialogBridge();
      if (native) {
        return native.pickSaveFile();
      }
      const file = await openBrowserFilePicker();
      if (!file) {
        return null;
      }
      const fullPath = resolveDesktopFilePath(file);
      if (!fullPath) {
        return null;
      }
      const { dir, fileName } = splitFilePath(fullPath);
      return {
        fullPath,
        dir,
        fileName: fileName || file.name,
      };
    },

    async pickFolder(initialPath?: string): Promise<string | null> {
      const native = getNativeDialogBridge();
      if (native) {
        return native.pickFolder(initialPath);
      }
      return null;
    },

    async listShortcutFilesInFolder(folderPath: string): Promise<string[]> {
      const native = getNativeDialogBridge();
      if (native?.listShortcutFilesInFolder) {
        return native.listShortcutFilesInFolder(folderPath);
      }
      return [];
    },
  };
}

export const dialogAdapter: DesktopDialogBridge = createDialogAdapter();
