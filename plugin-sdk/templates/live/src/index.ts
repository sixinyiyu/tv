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
//
// M3U/M3U8 and IPTV txt (#genre#) parsing is done by the host's Rust parser through
// `media.parseLivePlaylist`, so the plugin only needs to fetch the address and choose a fallback
// title. It supports grouped channels, multiple lines per channel, `#EXTVLCOPT` headers and
// `#EXTGRP`.

/** The instance's playlist address, or an error telling the user what to fill in. */
function playlistUrl(): string {
  const url = String(config.url ?? "").trim();
  if (!url) throw new Error(i18n.pick({ en: "Fill in the live source address first", zh: "请先填写直播源地址" }));
  if (!/^https?:\/\//i.test(url)) {
    throw new Error(i18n.pick({ en: "The live source address must start with http:// or https://", zh: "直播源地址必须以 http:// 或 https:// 开头" }));
  }
  return url;
}

function hostnameOf(url: string): string | null {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[/?#]/)[0] || null;
}

export const live: NTV.Live = {
  async channels() {
    const url = playlistUrl();
    const playlist = media.parseLivePlaylist(await http.get(url));
    return { title: playlist.title || hostnameOf(url), channels: playlist.channels };
  },
};
