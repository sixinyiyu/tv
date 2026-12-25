// Magnet playback bridge: turns a `magnet:?xt=urn:btih:...` URL into a loopback HTTP stream URL
// served by the built-in `ntv-torrent` (librqbit) engine so the native player can play it like
// any other media URL.
import { Torrent } from "ntv-torrent";

let streamSeed = 1;

/** Whether `url` is a BitTorrent magnet URI. */
export function isMagnetUrl(url: string): boolean {
  return /^magnet:\?/i.test(url.trim());
}

export interface OpenedTorrentStream {
  handleId: string;
  url: string;
  fileName: string;
  fileSize: number;
}

/**
 * Starts an embedded P2P stream for `magnet`, returning the local HTTP playback URL. The selected
 * file defaults to the largest playable video unless the magnet's `so` parameter says otherwise.
 * Aborting `signal` cancels metadata resolution; an aborted call stops any started handle.
 */
export async function openMagnetStream(url: string, signal?: AbortSignal): Promise<OpenedTorrentStream> {
  if (signal?.aborted) throw new Error("aborted");
  const cancelKey = `play-${Date.now().toString(36)}-${streamSeed++}`;
  const cancel = () => Torrent.cancel(cancelKey);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const handle = await Torrent.startStream({ mode: "embedded", infoHash: url.trim() }, cancelKey);
    if (signal?.aborted) {
      await Torrent.stop(handle.handleId, false).catch(() => {});
      throw new Error("aborted");
    }
    return { handleId: handle.handleId, url: handle.url, fileName: handle.fileName, fileSize: handle.fileSize };
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}

/** Stops a torrent stream handle and releases its loopback URL (cached pieces stay on disk). */
export async function stopMagnetStream(handleId: string): Promise<void> {
  await Torrent.stop(handleId, false);
}
