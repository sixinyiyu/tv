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

// Built-in live source plugin: fetches a user-configured M3U/M3U8 playlist or IPTV txt list and
// normalizes it into grouped channels with multiple streams. Channel names with the same group are
// merged so the UI can offer line selection. Both `#EXTVLCOPT` and inline `#EXTINF` attributes are
// understood; `#genre#` lines in IPTV txt set the group of the following channels.

const URL_RE = /^(https?|rtsp|rtmp|udp|rtp|srt|mms):\/\//i;
const ATTR_RE = /([\w-]+)="([^"]*)"/g;
const SOURCE_TYPES = "The live source must be an M3U / M3U8 playlist or an IPTV txt list";
const EMPTY_SOURCE = "No channels found; check the live source address";

/** @param {string} message */
function fail(message) {
  throw new Error(message);
}

const SOURCE_TYPES_TEXT = () =>
  i18n.pick({
    en: SOURCE_TYPES,
    zh: "直播源必须是 M3U / M3U8 播放列表或 IPTV txt",
  });
const EMPTY_SOURCE_TEXT = () =>
  i18n.pick({
    en: EMPTY_SOURCE,
    zh: "未发现频道，请检查直播源地址",
  });

/**
 * Maps one `#EXTVLCOPT` option to a playback header.
 * @param {string} key
 * @param {string} value
 * @param {Record<string, string>} headers
 */
function applyOption(key, value, headers) {
  const k = key.trim().toLowerCase();
  const v = value.trim();
  if (!v) return;
  if (k === "http-user-agent") headers["User-Agent"] = v;
  else if (k === "http-referrer" || k === "http-referer") headers["Referer"] = v;
  else if (k === "http-origin") headers["Origin"] = v;
  else if (k === "http-cookie") headers["Cookie"] = v;
  else if (k === "http-authorization") headers["Authorization"] = v;
}

/**
 * Extracts `key="value"` attributes from an `#EXTINF` line.
 * @param {string} line
 * @returns {Record<string, string>}
 */
function attributes(line) {
  /** @type {Record<string, string>} */
  const out = {};
  ATTR_RE.lastIndex = 0;
  let m;
  while ((m = ATTR_RE.exec(line))) out[m[1].toLowerCase()] = m[2].trim();
  return out;
}

/**
 * Creates a parser result builder: merges channels with the same group and name and keeps streams
 * in order.
 */
function builder() {
  /** @type {Map<string, { name: string, group: string | null, logo: string | null, streams: { name: string, url: string, headers?: Record<string, string> }[] }>} */
  const channels = new Map();
  /**
   * @param {string} name
   * @param {string | null} group
   * @param {string | null} logo
   * @param {string} url
   * @param {Record<string, string>} headers
   */
  const add = (name, group, logo, url, headers) => {
    const cleanName = name.trim();
    const cleanGroup = (group ?? "").trim() || null;
    const cleanLogo = (logo ?? "").trim() || null;
    const cleanUrl = url.trim();
    if (!cleanName || !cleanUrl || !URL_RE.test(cleanUrl)) return;
    const key = `${cleanGroup ?? ""}\u0000${cleanName}`;
    let channel = channels.get(key);
    if (!channel) {
      channel = { name: cleanName, group: cleanGroup, logo: cleanLogo, streams: [] };
      channels.set(key, channel);
    } else if (!channel.logo && cleanLogo) {
      channel.logo = cleanLogo;
    }
    const hasHeaders = Object.keys(headers).length > 0;
    if (channel.streams.some((s) => s.url === cleanUrl)) return;
    const stream = { name: `线路${channel.streams.length + 1}`, url: cleanUrl };
    if (hasHeaders) stream.headers = { ...headers };
    channel.streams.push(stream);
  };
  return { add, channels };
}

/**
 * Parses an M3U / M3U8 playlist.
 * @param {string[]} lines
 */
function parseM3u(lines) {
  const out = builder();
  /** @type {string | null} */
  let title = null;
  /** @type {{ name: string, group: string | null, logo: string | null } | null} */
  let pending = null;
  /** @type {Record<string, string>} */
  let headers = {};
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#PLAYLIST:")) {
      title = line.slice("#PLAYLIST:".length).trim() || title;
      continue;
    }
    if (line.startsWith("#EXTINF:")) {
      const attrs = attributes(line);
      const comma = line.indexOf(",");
      const label = comma >= 0 ? line.slice(comma + 1).trim() : "";
      pending = {
        name: label || attrs["tvg-name"] || "",
        group: attrs["group-title"] || null,
        logo: attrs["tvg-logo"] || null,
      };
      headers = {};
      continue;
    }
    if (line.startsWith("#EXTVLCOPT:")) {
      const option = line.slice("#EXTVLCOPT:".length);
      const eq = option.indexOf("=");
      if (eq > 0) applyOption(option.slice(0, eq), option.slice(eq + 1), headers);
      continue;
    }
    if (line.startsWith("#EXTGRP:")) {
      if (pending) pending.group = line.slice("#EXTGRP:".length).trim() || pending.group;
      continue;
    }
    if (line.startsWith("#")) continue;
    if (!pending || !URL_RE.test(line)) continue;
    out.add(pending.name, pending.group, pending.logo, line, headers);
    pending = null;
    headers = {};
  }
  return { title, channels: [...out.channels.values()] };
}

/**
 * Parses an IPTV txt list: `group,#genre#` sets the group for following `name,url` lines.
 * @param {string[]} lines
 */
function parseIptv(lines) {
  const out = builder();
  /** @type {string | null} */
  let group = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.endsWith(",#genre#") || line.includes(",#genre#")) {
      const cut = line.indexOf(",#genre#");
      group = line.slice(0, cut).trim() || null;
      continue;
    }
    const comma = line.indexOf(",");
    if (comma <= 0) continue;
    const name = line.slice(0, comma).trim();
    const url = line.slice(comma + 1).trim();
    out.add(name, group, null, url, {});
  }
  /** @type {string | null} */
  const title = null;
  return { title, channels: [...out.channels.values()] };
}

export const live = {
  async channels() {
    const url = (config.url ?? "").trim();
    if (!/^https?:\/\//i.test(url)) {
      fail(SOURCE_TYPES_TEXT());
    }
    const response = await http.request({ url });
    if (response.status < 200 || response.status >= 300) {
      fail(i18n.pick({ en: `The server returned HTTP ${response.status}`, zh: `服务器返回 HTTP ${response.status}` }));
    }
    const text = String(response.body ?? "").replace(/^\uFEFF/, "");
    const lines = text.split(/\r?\n/);
    const playlist = /#EXTM3U|#EXTINF/i.test(text) ? parseM3u(lines) : parseIptv(lines);
    if (playlist.channels.length === 0) fail(EMPTY_SOURCE_TEXT());
    /** @type {string | null} */
    let title = playlist.title;
    if (!title) title = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[/?#]/)[0] || null;
    return { title, channels: playlist.channels };
  },
};
