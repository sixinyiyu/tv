// Direct playback for catalog entries that carry their own play lines (`Media.play`) or live
// channels (`Section.layout === "live"`). Reuses the player page and playback session so the
// controls, history and playlist work exactly like source-matched playback.
import type { LiveChannel, Media } from "ntv-native";
import type { MatchHints } from "../sources/match";
import { nav } from "../../router";
import { findHistory } from "./history";
import { startPlayback, type PlayItem, type PlaybackSession } from "./session";

/** Starts playing a media entry's embedded lines; returns false when there is nothing to play. */
export function playMediaDirect(pluginId: string, media: Media): boolean {
  const items: PlayItem[] = [];
  for (const [lineIndex, line] of (media.play ?? []).entries()) {
    for (const [episodeIndex, episode] of (line.episodes ?? []).entries()) {
      if (!episode.url.trim()) continue;
      items.push({
        sourceId: `${pluginId}:direct`,
        pluginId,
        sourceName: line.name || `线路${lineIndex + 1}`,
        lineName: line.name || `线路${lineIndex + 1}`,
        episodeName: episode.name || media.title,
        episodeUrl: episode.url,
        resolve: false,
        key: episode.key ?? null,
        connections: Math.min(8, Math.max(1, episode.connections || 1)),
        subtitles: [],
        headers: episode.headers ?? {},
      });
      if (items.length > 0 && !episode.name && line.episodes.length > 1) {
        items[items.length - 1].episodeName = `第${episodeIndex + 1}集`;
      }
    }
  }
  if (items.length === 0) return false;
  const session: PlaybackSession = {
    title: media.title,
    mediaId: media.id,
    pluginId,
    media,
    items,
    index: 0,
  };
  startPlayback(session);
  nav.openPlayer();
  return true;
}

/** Starts playing a live channel from a catalog `live` section. */
export function playLiveChannel(pluginId: string, channel: LiveChannel): boolean {
  const items: PlayItem[] = [];
  for (const [index, stream] of channel.streams.entries()) {
    if (!stream.url.trim()) continue;
    const lineName = stream.name || `线路${index + 1}`;
    items.push({
      sourceId: `${pluginId}:live`,
      pluginId,
      sourceName: channel.group ?? lineName,
      lineName,
      episodeName: channel.name,
      episodeUrl: stream.url,
      resolve: false,
      key: `curated:live:${channel.name}:${stream.url}`,
      connections: 1,
      subtitles: [],
      headers: stream.headers ?? {},
      live: true,
    });
  }
  if (items.length === 0) return false;
  const media: Media = {
    id: `live:${channel.name}`,
    kind: "tv",
    title: channel.name,
    poster: channel.logo ?? null,
    backdrop: channel.logo ?? null,
  };
  const session: PlaybackSession = {
    title: channel.name,
    mediaId: media.id,
    pluginId,
    media,
    items,
    index: 0,
  };
  startPlayback(session);
  nav.openPlayer();
  return true;
}

/**
 * Plays the URL saved in watch history for this media, before trying to match playback sources.
 * A play failure from this session is routed back to the episode picker by the player.
 */
export function playHistoryReplay(
  pluginId: string,
  media: Media,
  mediaId: string,
  hints?: MatchHints,
): boolean {
  const entry = findHistory(`${pluginId}:${mediaId}`);
  const item = entry?.playback;
  if (!entry || !item || !item.episodeUrl.trim()) return false;
  const session: PlaybackSession = {
    title: media.title,
    mediaId,
    pluginId,
    media,
    items: [item],
    index: 0,
    fallback: { pluginId, mediaId, title: media.title, hints },
  };
  startPlayback(session);
  nav.openPlayer();
  return true;
}

/**
 * Play-button priority for a catalog media: its own embedded play URL first, then the URL from
 * watch history. Returns false when neither is available so the caller can open source matching.
 */
export function playMediaPreferred(
  pluginId: string,
  media: Media,
  mediaId: string,
  hints?: MatchHints,
): boolean {
  return playMediaDirect(pluginId, media) || playHistoryReplay(pluginId, media, mediaId, hints);
}
