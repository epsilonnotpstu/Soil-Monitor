import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './native';

/**
 * Saving a file from inside the Android WebView.
 *
 * A plain `<a download>` works in a browser and does nothing in a Capacitor
 * WebView: there is no download manager behind it, so the tap silently fails.
 * On a device the bytes are fetched, written to the app's documents directory,
 * and handed to the system share sheet so the student can put them in Drive,
 * email them to a supervisor, or open them in a spreadsheet app.
 *
 * On the web this is not used at all — the anchor is left to do its job, which
 * streams the response instead of holding it in memory.
 */

function base64FromBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Could not read the file.'));
        return;
      }
      // Strip the data: URL prefix; Filesystem wants bare base64.
      const comma = result.indexOf(',');
      resolve(comma === -1 ? result : result.slice(comma + 1));
    };
    reader.readAsDataURL(blob);
  });
}

export type NativeDownloadResult =
  | { status: 'handled' }
  | { status: 'not-native' }
  | { status: 'failed'; reason: string };

export async function saveAndShare(
  url: string,
  filename: string,
  title: string,
): Promise<NativeDownloadResult> {
  if (!isNative()) return { status: 'not-native' };

  try {
    const response = await fetch(url);
    if (!response.ok) {
      return { status: 'failed', reason: `HTTP ${response.status}` };
    }

    const blob = await response.blob();
    const data = await base64FromBlob(blob);

    const written = await Filesystem.writeFile({
      path: filename,
      data,
      directory: Directory.Documents,
      recursive: true,
    });

    await Share.share({
      title,
      // A file:// URI the share sheet can hand to another app.
      url: written.uri,
      dialogTitle: title,
    });

    return { status: 'handled' };
  } catch (error) {
    return {
      status: 'failed',
      reason: error instanceof Error ? error.message : 'unknown',
    };
  }
}
