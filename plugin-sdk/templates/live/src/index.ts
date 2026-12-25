// ==NTVPlugin==
// @id          __ID__
// @name        __NAME__
// @version     1
// @api         2
// @provides    live
// @description __NAME__
// @hosts       *
// @field       url url Live playlist address
// ==/NTVPlugin==

// A live source: the app asks for the channels of this source whenever the live page opens.
// The user adds one instance per playlist and fills in `@field url`, so the host is not known in
// advance — that is what `@hosts *` is for.

/** The instance's playlist address, or an error telling the user what to fill in. */
function playlistUrl(): string {
  const url = String(config.url ?? "").trim();
  if (!url) throw new Error(i18n.pick({ en: "Fill in the live source address first", zh: "请先填写直播源地址" }));
  if (!/^https?:\/\//i.test(url)) {
    throw new Error(i18n.pick({ en: "The live source address must start with http:// or https://", zh: "直播源地址必须以 http:// 或 https:// 开头" }));
  }
  return url;
}

/** Extracts `key="value"` attributes from an `#EXTINF` line. */
function attributes(line: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const match of line.matchAll(/([\w-]+)="([^"]*)"/g)) {
    const key = match[1];
    const value = match[2];
    if (key && value !== undefined) out[key.toLowerCase()] = value.trim();
  }
  return out;
}

/** Parses an M3U/M3U8 playlist into the host's live channel shape. */
function parseM3u(text: string): NTV.LivePlaylist {
  const channels: NTV.LiveChannel[] = [];
  let pending: { name: string; group?: string; logo?: string } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#EXTINF:')) {
      const attrs = attributes(line);
      const comma = line.indexOf(',');
      const name = (comma >= 0 ? line.slice(comma + 1).trim() : '') || attrs['tvg-name'] || '';
      pending = { name, group: attrs['group-title'], logo: attrs['tvg-logo'] };
    } else if (line && !line.startsWith('#') && pending && /^[a-z][a-z0-9+.-]*:\/\//i.test(line)) {
      const same = channels.find((c) => c.name === pending!.name && (c.group ?? '') === (pending!.group ?? ''));
      if (same) {
        same.streams.push({ name: `线路${same.streams.length + 1}`, url: line });
      } else {
        channels.push({ name: pending.name, group: pending.group, logo: pending.logo, streams: [{ name: '线路1', url: line }] });
      }
      pending = null;
    }
  }
  if (channels.length === 0) {
    throw new Error(i18n.pick({ en: "No channels found; check the live source address", zh: "未发现频道，请检查直播源地址" }));
  }
  return { title: 'Live', channels };
}

export const live: NTV.Live = {
  async channels() {
    const text = await http.get(playlistUrl());
    return parseM3u(text);
  },
};
