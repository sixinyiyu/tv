//! Pure Rust parser for live source playlists (M3U/M3U8 and IPTV txt).
//!
//! Kept dependency-free and side-effect-free: the host fetches the text (with its headers,
//! redirect and cancellation rules), then calls [`parse_live_playlist`]. The parser enforces size
//! and channel caps and returns the same normalized [`LivePlaylist`] type used by the `live`
//! extension point.

use std::{
    collections::{BTreeMap, HashMap},
    fmt,
};

use crate::i18n::tr;

use super::live::{LiveChannel, LivePlaylist, LiveStream, MAX_LIVE_CHANNELS};

/// Maximum playlist text accepted by the parser (16 MiB).
pub const MAX_LIVE_PLAYLIST_BYTES: usize = 16 * 1024 * 1024;
/// Maximum streams retained per channel (protects against malformed playlists).
const MAX_STREAMS_PER_CHANNEL: usize = 64;

const ALLOWED_SCHEMES: &[&str] = &["http", "https", "rtsp", "rtmp", "udp", "rtp", "srt", "mms"];

/// Why a live playlist could not be parsed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LiveParseError {
    /// The text is valid but contains no playable channels.
    NoChannels,
    /// The input exceeds [`MAX_LIVE_PLAYLIST_BYTES`].
    TooLarge,
}

impl fmt::Display for LiveParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoChannels => f.write_str(&tr!("plugin_error.live_empty")),
            Self::TooLarge => f.write_str(&tr!(
                "host.live_playlist_too_large",
                max = MAX_LIVE_PLAYLIST_BYTES / (1024 * 1024)
            )),
        }
    }
}

impl std::error::Error for LiveParseError {}

struct Pending {
    name: String,
    group: Option<String>,
    logo: Option<String>,
}

fn clean_option(value: Option<String>) -> Option<String> {
    value
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
}

fn strip_prefix_ci<'a>(line: &'a str, prefix: &str) -> Option<&'a str> {
    if line.len() >= prefix.len()
        && line.as_bytes()[..prefix.len()].eq_ignore_ascii_case(prefix.as_bytes())
    {
        Some(&line[prefix.len()..])
    } else {
        None
    }
}

fn contains_ignore_case(text: &str, needle: &str) -> bool {
    !needle.is_empty()
        && text
            .as_bytes()
            .windows(needle.len())
            .any(|window| window.eq_ignore_ascii_case(needle.as_bytes()))
}

/// Whether a stream URL uses a scheme supported by live playback (same set as the JS parser).
fn is_live_url(url: &str) -> bool {
    let Some((scheme, _)) = url.split_once("://") else {
        return false;
    };
    ALLOWED_SCHEMES
        .iter()
        .any(|allowed| scheme.eq_ignore_ascii_case(allowed))
}

/// First comma outside double-quoted EXTINF attributes, so a comma inside a quoted value is safe.
fn first_unquoted_comma(text: &str) -> Option<usize> {
    let mut quoted = false;
    for (index, byte) in text.bytes().enumerate() {
        match byte {
            b'"' => quoted = !quoted,
            b',' if !quoted => return Some(index),
            _ => {}
        }
    }
    None
}

/// Extracts `key="value"` attributes from an EXTINF line (case-insensitive keys).
fn attributes(line: &str) -> HashMap<String, String> {
    let bytes = line.as_bytes();
    let mut out = HashMap::new();
    let mut i = 0;
    while i < bytes.len() {
        if !(bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_' || bytes[i] == b'-') {
            i += 1;
            continue;
        }
        let key_start = i;
        while i < bytes.len()
            && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_' || bytes[i] == b'-')
        {
            i += 1;
        }
        let key = &line[key_start..i];
        if bytes.get(i) == Some(&b'=') && bytes.get(i + 1) == Some(&b'"') {
            i += 2;
            let value_start = i;
            while i < bytes.len() && bytes[i] != b'"' {
                i += 1;
            }
            if i <= bytes.len() {
                out.insert(
                    key.to_ascii_lowercase(),
                    line[value_start..i].trim().to_owned(),
                );
                if i < bytes.len() {
                    i += 1;
                }
            }
        }
    }
    out
}

fn apply_vlc_option(key: &str, value: &str, headers: &mut BTreeMap<String, String>) {
    let key = key.trim().to_ascii_lowercase();
    let value = value.trim();
    if value.is_empty() {
        return;
    }
    let header = match key.as_str() {
        "http-user-agent" => "User-Agent",
        "http-referrer" | "http-referer" => "Referer",
        "http-origin" => "Origin",
        "http-cookie" => "Cookie",
        "http-authorization" => "Authorization",
        _ => return,
    };
    headers.insert(header.to_owned(), value.to_owned());
}

#[allow(clippy::too_many_arguments)]
fn add_channel(
    channels: &mut Vec<LiveChannel>,
    index_by_key: &mut HashMap<(String, String), usize>,
    name: String,
    group: Option<String>,
    logo: Option<String>,
    url: String,
    headers: BTreeMap<String, String>,
) {
    let name = name.trim().to_owned();
    let url = url.trim().to_owned();
    if name.is_empty() || !is_live_url(&url) {
        return;
    }
    let group = clean_option(group);
    let logo = clean_option(logo);
    let key = (group.clone().unwrap_or_default(), name.clone());
    if let Some(&position) = index_by_key.get(&key) {
        let channel = &mut channels[position];
        if channel.logo.is_none() {
            channel.logo = logo;
        }
        if channel.streams.iter().any(|stream| stream.url == url)
            || channel.streams.len() >= MAX_STREAMS_PER_CHANNEL
        {
            return;
        }
        let line = channel.streams.len() + 1;
        channel.streams.push(LiveStream {
            name: Some(format!("线路{line}")),
            url,
            headers,
        });
        return;
    }
    if channels.len() >= MAX_LIVE_CHANNELS {
        return;
    }
    let position = channels.len();
    channels.push(LiveChannel {
        name,
        group,
        logo,
        streams: vec![LiveStream {
            name: Some("线路1".to_owned()),
            url,
            headers,
        }],
    });
    index_by_key.insert(key, position);
}

fn parse_m3u(text: &str) -> LivePlaylist {
    let mut title = None;
    let mut pending: Option<Pending> = None;
    let mut headers = BTreeMap::new();
    let mut channels = Vec::new();
    let mut index_by_key = HashMap::new();

    for raw in text.lines() {
        let line = raw.trim();
        if line.is_empty() {
            continue;
        }
        if let Some(rest) = strip_prefix_ci(line, "#PLAYLIST:") {
            let value = rest.trim();
            if !value.is_empty() {
                title = Some(value.to_owned());
            }
            continue;
        }
        if let Some(rest) = strip_prefix_ci(line, "#EXTINF:") {
            let attrs = attributes(rest);
            let name = first_unquoted_comma(rest)
                .map(|at| rest[at + 1..].trim())
                .filter(|value| !value.is_empty())
                .map(str::to_owned)
                .or_else(|| {
                    attrs
                        .get("tvg-name")
                        .cloned()
                        .filter(|value| !value.is_empty())
                })
                .unwrap_or_default();
            pending = Some(Pending {
                name,
                group: attrs.get("group-title").cloned(),
                logo: attrs.get("tvg-logo").cloned(),
            });
            headers.clear();
            continue;
        }
        if let Some(rest) = strip_prefix_ci(line, "#EXTVLCOPT:") {
            if let Some((key, value)) = rest.split_once('=') {
                apply_vlc_option(key, value, &mut headers);
            }
            continue;
        }
        if let Some(rest) = strip_prefix_ci(line, "#EXTGRP:") {
            if let Some(pending) = pending.as_mut() {
                let value = rest.trim();
                if !value.is_empty() {
                    pending.group = Some(value.to_owned());
                }
            }
            continue;
        }
        if line.starts_with('#') {
            continue;
        }
        if let Some(current) = pending.as_ref()
            && is_live_url(line)
        {
            add_channel(
                &mut channels,
                &mut index_by_key,
                current.name.clone(),
                current.group.clone(),
                current.logo.clone(),
                line.to_owned(),
                headers.clone(),
            );
            pending = None;
            headers.clear();
        }
    }

    LivePlaylist {
        title: clean_option(title),
        channels,
    }
    .normalize()
}

fn parse_iptv(text: &str) -> LivePlaylist {
    let mut group = None;
    let mut channels = Vec::new();
    let mut index_by_key = HashMap::new();

    for raw in text.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if let Some(cut) = line.find(",#genre#") {
            let value = line[..cut].trim();
            group = if value.is_empty() {
                None
            } else {
                Some(value.to_owned())
            };
            continue;
        }
        let Some(comma) = line.find(',') else {
            continue;
        };
        let name = line[..comma].trim();
        let url = line[comma + 1..].trim();
        if name.is_empty() || !is_live_url(url) {
            continue;
        }
        add_channel(
            &mut channels,
            &mut index_by_key,
            name.to_owned(),
            group.clone(),
            None,
            url.to_owned(),
            BTreeMap::new(),
        );
    }

    LivePlaylist {
        title: None,
        channels,
    }
    .normalize()
}

/// Parses an M3U/M3U8 playlist or an IPTV txt list into the normalized live playlist type.
///
/// M3U is detected by `#EXTM3U` / `#EXTINF` (case-insensitive); all other text is parsed as
/// IPTV txt (`group,#genre#` followed by `name,url` lines). Invalid lines are skipped; playable
/// channels are merged by `(group, name)`, with duplicate stream URLs removed.
pub fn parse_live_playlist(text: &str) -> Result<LivePlaylist, LiveParseError> {
    if text.len() > MAX_LIVE_PLAYLIST_BYTES {
        return Err(LiveParseError::TooLarge);
    }
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let playlist = if contains_ignore_case(text, "#EXTM3U") || contains_ignore_case(text, "#EXTINF")
    {
        parse_m3u(text)
    } else {
        parse_iptv(text)
    };
    if playlist.channels.is_empty() {
        return Err(LiveParseError::NoChannels);
    }
    Ok(playlist)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_m3u_with_headers_and_merges_lines() {
        let text = "\u{feff}#EXTM3U\r\n\
            #PLAYLIST: 示例直播\r\n\
            #EXTINF:-1 tvg-logo=\"https://a.com/1.png\" group-title=\"央视\",CCTV-1\r\n\
            #EXTVLCOPT:http-user-agent=UA/1.0\r\n\
            #EXTVLCOPT:http-referrer=https://a.com/\r\n\
            http://a.com/1.m3u8\r\n\
            #EXTINF:-1 group-title=\"央视\",CCTV-1\r\n\
            http://a.com/2.m3u8\r\n\
            #EXTINF:-1,湖南卫视\r\n\
            #EXTGRP:卫视\r\n\
            rtmp://a.com/live\r\n";
        let playlist = parse_live_playlist(text).unwrap();
        assert_eq!(playlist.title.as_deref(), Some("示例直播"));
        assert_eq!(playlist.channels.len(), 2);
        let cctv = &playlist.channels[0];
        assert_eq!(cctv.name, "CCTV-1");
        assert_eq!(cctv.group.as_deref(), Some("央视"));
        assert_eq!(cctv.streams.len(), 2);
        assert_eq!(cctv.streams[0].headers["User-Agent"], "UA/1.0");
        assert_eq!(cctv.streams[0].headers["Referer"], "https://a.com/");
        assert_eq!(cctv.streams[1].name.as_deref(), Some("线路2"));
        assert_eq!(playlist.channels[1].name, "湖南卫视");
        assert_eq!(playlist.channels[1].group.as_deref(), Some("卫视"));
    }

    #[test]
    fn parses_iptv_txt_genres_and_merges_same_channel() {
        let playlist = parse_live_playlist(
            "央视,#genre#\nCCTV-1,http://a.com/1.m3u8\nCCTV-1,http://a.com/2.m3u8\n卫视,#genre#\n湖南卫视,http://a.com/3.m3u8\n",
        )
        .unwrap();
        assert_eq!(playlist.channels.len(), 2);
        assert_eq!(playlist.channels[0].name, "CCTV-1");
        assert_eq!(playlist.channels[0].group.as_deref(), Some("央视"));
        assert_eq!(playlist.channels[0].streams.len(), 2);
        assert_eq!(playlist.channels[1].name, "湖南卫视");
    }

    #[test]
    fn rejects_empty_and_oversized_playlists() {
        assert_eq!(parse_live_playlist(""), Err(LiveParseError::NoChannels));
        assert_eq!(
            parse_live_playlist("#EXTM3U\n#EXTINF:-1,\n"),
            Err(LiveParseError::NoChannels)
        );
        let huge = "x".repeat(MAX_LIVE_PLAYLIST_BYTES + 1);
        assert_eq!(parse_live_playlist(&huge), Err(LiveParseError::TooLarge));
    }

    #[test]
    fn truncated_and_invalid_lines_do_not_panic() {
        let playlist =
            parse_live_playlist("#EXTM3U\n#EXTINF:-1,坏数据\n#EXTVLCOPT:http-user-agent=UA\n")
                .unwrap_err();
        assert_eq!(playlist, LiveParseError::NoChannels);
        let playlist = parse_live_playlist(
            "#EXTM3U\n#EXTINF:-1 group-title=\"央视\",CCTV-1\nhttp://a.com/1.m3u8\n#EXTINF:-1,末尾截断",
        )
        .unwrap();
        assert_eq!(playlist.channels.len(), 1);
    }

    #[test]
    fn caps_the_number_of_channels() {
        let mut text = String::from("#EXTM3U\n");
        for index in 0..(MAX_LIVE_CHANNELS + 25) {
            text.push_str(&format!(
                "#EXTINF:-1 group-title=\"台\",Channel {index}\nhttp://a.com/{index}.m3u8\n"
            ));
        }
        let playlist = parse_live_playlist(&text).unwrap();
        assert_eq!(playlist.channels.len(), MAX_LIVE_CHANNELS);
    }

    #[test]
    fn deduplicates_same_stream_url() {
        let playlist = parse_live_playlist(
            "#EXTM3U\n#EXTINF:-1 group-title=\"央视\",CCTV-1\nhttp://a.com/1.m3u8\n#EXTINF:-1 group-title=\"央视\",CCTV-1\nhttp://a.com/1.m3u8\n",
        )
        .unwrap();
        assert_eq!(playlist.channels[0].streams.len(), 1);
    }
}
