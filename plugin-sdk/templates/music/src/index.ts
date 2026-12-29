// ==NTVPlugin==
// @id          __ID__
// @name        __NAME__
// @version     1
// @api         2
// @provides    music
// @description __NAME__
// @hosts       *
// @field       api url API address
// ==/NTVPlugin==

// A music source: the app searches this source by keyword, asks it for a playable URL and
// optionally reads lyrics. The user adds one instance per site and fills in `@field api`, so the
// host is not known in advance — that is what `@hosts *` is for.

/** The instance's API address, without a trailing slash. */
function api(): string {
  const base = String(config.api ?? "").replace(/\/+$/, "");
  if (!base) throw new Error(i18n.pick({ en: "Fill in the API address first", zh: "请先填写 API 地址" }));
  return base;
}

interface ApiTrack {
  id: string | number;
  title: string;
  artist?: string;
  album?: string;
  artwork?: string;
  duration?: number | string;
  streamUrl?: string;
  lyric?: string;
}

export const music: NTV.Music = {
  async search(keyword, page) {
    const body = await http.get(`${api()}/search?q=${encodeURIComponent(keyword)}&page=${page}`);
    const data = util.parseJson(body) as { items?: ApiTrack[]; hasMore?: boolean };
    const items = (data.items ?? []).map((track) => ({
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork: track.artwork,
      duration: track.duration,
      // Plugin-private fields: the host hands them back to getMediaSource and getLyric.
      extra: { streamUrl: track.streamUrl, lyric: track.lyric },
    }));
    return { items, hasMore: Boolean(data.hasMore) };
  },

  async getMediaSource(item, _quality) {
    const url = String(item.extra?.streamUrl ?? "");
    if (!/^https?:\/\//i.test(url)) {
      throw new Error(i18n.pick({ en: "This track has no playable URL", zh: "这首歌没有可播放地址" }));
    }
    return { url };
  },

  async getLyric(item) {
    const lyric = item.extra?.lyric;
    return typeof lyric === "string" && lyric.trim() ? { rawLrc: lyric } : null;
  },
};
