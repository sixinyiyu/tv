//! Live TV domain types (`live` extension point): playlists, channels, and their streams.

use std::collections::BTreeMap;

use nsh_core::prelude::*;
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

use super::{media::clean, source::clean_headers};

/// Maximum channels retained from one live source (protects the UI from malformed playlists).
pub(crate) const MAX_LIVE_CHANNELS: usize = 5000;

/// One playable stream (line) of a live channel.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveStream {
    /// Display name of the line, such as "线路1" or "高清".
    #[serde(default, deserialize_with = "super::media::lenient::opt_string")]
    pub name: Option<String>,
    /// Media URL (`http` / `https` and, for custom schemes, passed through for the native player).
    #[serde(default, deserialize_with = "super::media::lenient::string")]
    pub url: String,
    /// Request headers for playback (`Referer`, `User-Agent`, etc.).
    #[serde(default)]
    pub headers: BTreeMap<String, String>,
}

impl LiveStream {
    fn normalize(mut self) -> Option<Self> {
        self.url = self.url.trim().to_owned();
        if self.url.is_empty() {
            return None;
        }
        self.name = clean(self.name.take());
        self.headers = clean_headers(std::mem::take(&mut self.headers));
        Some(self)
    }
}

/// One live channel, possibly with several lines (streams) sharing its name and group.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveChannel {
    #[serde(default, deserialize_with = "super::media::lenient::string")]
    pub name: String,
    #[serde(default, deserialize_with = "super::media::lenient::opt_string")]
    pub group: Option<String>,
    #[serde(default, deserialize_with = "super::media::lenient::opt_string")]
    pub logo: Option<String>,
    #[serde(default, deserialize_with = "lenient_streams")]
    pub streams: Vec<LiveStream>,
}

impl LiveChannel {
    pub(crate) fn normalize(mut self) -> Option<Self> {
        self.name = clean(Some(self.name))?;
        self.group = clean(self.group.take());
        self.logo = clean(self.logo.take());
        self.streams = std::mem::take(&mut self.streams)
            .into_iter()
            .filter_map(LiveStream::normalize)
            .collect();
        if self.streams.is_empty() {
            return None;
        }
        Some(self)
    }
}

/// A live playlist returned by `live.channels()`.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LivePlaylist {
    #[serde(default, deserialize_with = "super::media::lenient::opt_string")]
    pub title: Option<String>,
    #[serde(default, deserialize_with = "lenient_channels")]
    pub channels: Vec<LiveChannel>,
}

impl LivePlaylist {
    pub fn normalize(mut self) -> Self {
        self.title = clean(self.title.take());
        self.channels = std::mem::take(&mut self.channels)
            .into_iter()
            .filter_map(LiveChannel::normalize)
            .take(MAX_LIVE_CHANNELS)
            .collect();
        self
    }
}

/// Deserializes an array of channels, dropping entries that do not match the channel shape.
fn lenient_channels<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Vec<LiveChannel>, D::Error> {
    Ok(match Value::deserialize(deserializer)? {
        Value::Array(items) => items
            .into_iter()
            .filter_map(|item| serde_json::from_value::<LiveChannel>(item).ok())
            .collect(),
        _ => Vec::new(),
    })
}

/// Deserializes an array of streams, dropping entries that do not match the stream shape.
fn lenient_streams<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Vec<LiveStream>, D::Error> {
    Ok(match Value::deserialize(deserializer)? {
        Value::Array(items) => items
            .into_iter()
            .filter_map(|item| serde_json::from_value::<LiveStream>(item).ok())
            .collect(),
        _ => Vec::new(),
    })
}
