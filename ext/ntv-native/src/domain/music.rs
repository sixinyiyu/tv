//! Music source domain types (`music` extension point): searchable tracks, albums and artists.
//!
//! The music extension point follows the same shape as the playback source one, with functions
//! named after the actions they perform (`search`, `getMediaSource`, `getAlbumInfo`,
//! `getArtistWorks`, `getTopLists`, `getTopListDetail`, `getLyric`). A [`MusicItem`] carries the
//! common display fields and an `extra` map for whatever the plugin needs to resolve its URL
//! later (for example Bilibili's `bvid`, `aid` and `cid`).

use std::collections::BTreeMap;

use nsh_core::prelude::*;
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

use super::media::{clean, lenient};
use crate::i18n::tr;

/// Maximum items kept in one music page.
const MAX_MUSIC_ITEMS: usize = 200;

/// One music entry: a track, album, artist or top-list entry.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicItem {
    #[serde(deserialize_with = "lenient::string")]
    pub id: String,
    #[serde(deserialize_with = "lenient::string")]
    pub title: String,
    #[serde(default, deserialize_with = "lenient::opt_string")]
    pub artist: Option<String>,
    #[serde(default, deserialize_with = "lenient::opt_string")]
    pub album: Option<String>,
    #[serde(default, deserialize_with = "lenient::opt_string")]
    pub artwork: Option<String>,
    /// Duration in seconds; a string such as `03:45` is accepted too.
    #[serde(default, deserialize_with = "opt_duration")]
    pub duration: Option<u32>,
    /// Plugin-private fields handed back to `getMediaSource`, `getAlbumInfo` and the other actions.
    #[prop(default)]
    #[serde(default)]
    pub extra: BTreeMap<String, Value>,
}

impl MusicItem {
    pub fn normalize(mut self) -> Option<Self> {
        self.id = clean(Some(self.id))?;
        self.title = clean(Some(self.title))?;
        for field in [&mut self.artist, &mut self.album, &mut self.artwork] {
            *field = clean(field.take());
        }
        self.duration = self.duration.filter(|value| *value > 0);
        Some(self)
    }
}

/// A page of music items.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicPage {
    #[prop(default)]
    #[serde(default, deserialize_with = "music_items")]
    pub items: Vec<MusicItem>,
    #[prop(default)]
    #[serde(default)]
    pub has_more: bool,
}

impl MusicPage {
    pub fn normalize(mut self) -> Self {
        self.items = std::mem::take(&mut self.items)
            .into_iter()
            .filter_map(MusicItem::normalize)
            .take(MAX_MUSIC_ITEMS)
            .collect();
        self
    }
}

/// One group of top lists (for example Bilibili's “排行榜”, “每周必看”).
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicTopListGroup {
    #[serde(default, deserialize_with = "lenient::opt_string")]
    pub title: Option<String>,
    #[prop(default)]
    #[serde(default, deserialize_with = "music_items")]
    pub items: Vec<MusicItem>,
}

impl MusicTopListGroup {
    pub fn normalize(mut self) -> Self {
        self.title = clean(self.title.take());
        self.items = std::mem::take(&mut self.items)
            .into_iter()
            .filter_map(MusicItem::normalize)
            .take(MAX_MUSIC_ITEMS)
            .collect();
        self
    }
}

/// Lyrics returned by `getLyric`.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicLyric {
    #[serde(default, alias = "lrc", deserialize_with = "lenient::opt_string")]
    pub raw_lrc: Option<String>,
    #[serde(default, deserialize_with = "lenient::opt_string")]
    pub translation: Option<String>,
}

impl MusicLyric {
    pub fn normalize(mut self) -> Self {
        self.raw_lrc = clean(self.raw_lrc.take());
        self.translation = clean(self.translation.take());
        self
    }
}

/// Deserializes a list of music items, dropping invalid entries.
fn music_items<'de, D: Deserializer<'de>>(d: D) -> Result<Vec<MusicItem>, D::Error> {
    Ok(match Value::deserialize(d)? {
        Value::Array(items) => items
            .into_iter()
            .filter_map(|value| serde_json::from_value::<MusicItem>(value).ok())
            .collect(),
        _ => Vec::new(),
    })
}

/// A duration in seconds from a number or `mm:ss` / `hh:mm:ss`.
fn opt_duration<'de, D: Deserializer<'de>>(d: D) -> Result<Option<u32>, D::Error> {
    let seconds = match Value::deserialize(d)? {
        Value::Number(number) => number.as_f64(),
        Value::String(text) => {
            let text = text.trim();
            if let Ok(value) = text.parse::<f64>() {
                Some(value)
            } else {
                let mut total = 0.0;
                let mut valid = !text.is_empty();
                for part in text.split(':') {
                    match part.trim().parse::<f64>() {
                        Ok(value) => total = total * 60.0 + value,
                        Err(_) => {
                            valid = false;
                            break;
                        }
                    }
                }
                valid.then_some(total)
            }
        }
        _ => None,
    };
    Ok(seconds
        .filter(|value| value.is_finite() && *value > 0.0 && *value <= f64::from(u32::MAX))
        .map(|value| value.round() as u32))
}

/// Wraps a raw music page-shaped value `{ items|data, hasMore|isEnd }` into a [`MusicPage`].
///
/// Accepting both spellings makes converting existing music plugins cheap while native plugins
/// still return the documented `{ items, hasMore }`.
pub fn page_from_value(value: Value) -> Option<MusicPage> {
    let Value::Object(mut object) = value else {
        return None;
    };
    let items = object
        .remove("items")
        .or_else(|| object.remove("data"))
        .unwrap_or(Value::Array(Vec::new()));
    let has_more = object
        .get("hasMore")
        .and_then(Value::as_bool)
        .or_else(|| object.get("isEnd").and_then(Value::as_bool).map(|end| !end))
        .unwrap_or(false);
    Some(
        MusicPage {
            items: music_items(Value::Array(match items {
                Value::Array(items) => items,
                _ => Vec::new(),
            }))
            .ok()?,
            has_more,
        }
        .normalize(),
    )
}

/// Parses the result of `getAlbumInfo` (either `{ items }` or `{ musicList }`) into a page.
pub fn album_page_from_value(value: Value) -> Option<MusicPage> {
    let Value::Object(mut object) = value else {
        return None;
    };
    let items = object
        .remove("items")
        .or_else(|| object.remove("musicList"))
        .unwrap_or(Value::Array(Vec::new()));
    Some(
        MusicPage {
            items: music_items(items).ok()?,
            has_more: false,
        }
        .normalize(),
    )
}

/// Parses the result of `getTopLists`: groups of `{ title, items|data }`.
pub fn top_groups_from_value(value: Value) -> Vec<MusicTopListGroup> {
    let groups = match value {
        Value::Array(groups) => groups,
        Value::Object(mut object) => object
            .remove("items")
            .or_else(|| object.remove("data"))
            .and_then(|value| value.as_array().cloned())
            .unwrap_or_default(),
        _ => Vec::new(),
    };
    groups
        .into_iter()
        .filter_map(|group| {
            let Value::Object(mut object) = group else {
                return None;
            };
            let title = object
                .remove("title")
                .and_then(|value| value.as_str().map(str::to_owned));
            let items = object
                .remove("items")
                .or_else(|| object.remove("data"))
                .unwrap_or(Value::Array(Vec::new()));
            Some(
                MusicTopListGroup {
                    title,
                    items: music_items(items).ok()?,
                }
                .normalize(),
            )
        })
        .filter(|group| !group.items.is_empty() || group.title.is_some())
        .collect()
}

/// Validates a plugin's `getMediaSource` result as a playable `http(s)` URL with headers.
pub fn media_source_url(value: Value) -> Option<super::Resolved> {
    serde_json::from_value::<super::Resolved>(value)
        .ok()
        .and_then(super::Resolved::normalize)
}

/// A required music export failed to return a usable value.
pub fn invalid_export(export: &str) -> crate::application::runtime::PluginError {
    crate::application::runtime::PluginError::Invalid(tr!(
        "plugin_error.detail",
        what = export,
        reason = tr!("plugin_error.music_result", export = export)
    ))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn normalizes_music_items_and_pages() {
        let item: MusicItem = serde_json::from_value(json!({
            "id": 123,
            "title": " 晴天 ",
            "artist": " 周杰伦 ",
            "album": " 叶惠美 ",
            "artwork": " https://a.com/1.jpg ",
            "duration": "04:29",
            "extra": { "bvid": "BV1", "cid": 42 },
        }))
        .unwrap();
        let item = item.normalize().unwrap();
        assert_eq!(item.id, "123");
        assert_eq!(item.title, "晴天");
        assert_eq!(item.artist.as_deref(), Some("周杰伦"));
        assert_eq!(item.duration, Some(269));
        assert_eq!(item.extra["bvid"], json!("BV1"));

        let page = page_from_value(json!({
            "data": [{ "id": "1", "title": "A" }, { "id": "", "title": "bad" }, null],
            "isEnd": false,
        }))
        .unwrap();
        assert_eq!(page.items.len(), 1);
        assert!(page.has_more);
    }

    #[test]
    fn parses_album_and_top_groups() {
        let album = album_page_from_value(json!({
            "musicList": [{ "id": "1", "title": "A" }, { "id": "2", "title": "B" }],
        }))
        .unwrap();
        assert_eq!(album.items.len(), 2);

        let groups = top_groups_from_value(json!([
            { "title": "排行榜", "data": [{ "id": "rank", "title": "全站" }] },
            { "title": "空列表", "data": [] },
            "坏数据",
        ]));
        assert_eq!(groups.len(), 2);
        assert_eq!(groups[0].items.len(), 1);
        assert_eq!(groups[1].items.len(), 0);
    }
}
