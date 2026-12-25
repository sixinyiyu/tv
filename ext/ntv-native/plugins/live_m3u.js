// ==NTVPlugin==
// @id          live_m3u
// @name        直播源（M3U / IPTV）
// @name:en     Live source (M3U / IPTV)
// @version     1
// @api         2
// @provides    live
// @description 支持 M3U / M3U8 播放列表与 IPTV txt（#genre# 分组）的直播源
// @description:en Live TV sources from M3U / M3U8 playlists and IPTV txt lists with #genre# groups
// @hosts       *
// @field       url url 直播源地址（如 https://example.com/tv.m3u 或 iptv.txt）
// @field:en    url Source address (such as https://example.com/tv.m3u or iptv.txt)
// ==/NTVPlugin==

// Built-in live source plugin: the host fetches the user-configured address (keeping its host
// allowlist, redirects and cancellation rules), then the Rust host parses M3U/M3U8 or IPTV txt
// via `media.parseLivePlaylist` and returns normalized grouped channels.

const SOURCE_TYPES = "The live source must be an M3U / M3U8 playlist or an IPTV txt list";

function fail(message) {
  throw new Error(message);
}

function sourceTypesText() {
  return i18n.pick({
    en: SOURCE_TYPES,
    zh: "直播源必须是 M3U / M3U8 播放列表或 IPTV txt",
  });
}

function hostnameOf(url) {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[/?#]/)[0] || null;
}

export const live = {
  async channels() {
    const url = (config.url ?? "").trim();
    if (!/^https?:\/\//i.test(url)) {
      fail(sourceTypesText());
    }
    const response = await http.request({ url });
    if (response.status < 200 || response.status >= 300) {
      fail(i18n.pick({ en: `The server returned HTTP ${response.status}`, zh: `服务器返回 HTTP ${response.status}` }));
    }
    const playlist = media.parseLivePlaylist(String(response.body ?? ""));
    return {
      title: playlist.title || hostnameOf(url),
      channels: playlist.channels,
    };
  },
};
