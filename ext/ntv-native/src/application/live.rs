//! Live TV use cases (`live` extension point): fetching and normalizing a source's channel playlist.

use super::runtime::{self, PluginError, PluginRef};
use crate::{
    domain::{Capability, LivePlaylist},
    infrastructure::script::Services,
};

/// Fetches the live playlist from `live.channels()`, normalizing channels/streams.
pub async fn channels(plugin: &PluginRef, services: Services) -> Result<LivePlaylist, PluginError> {
    let playlist =
        runtime::call_typed::<LivePlaylist>(plugin, Capability::Live, "channels", &[], services)
            .await?
            .normalize();
    if playlist.channels.is_empty() {
        return Err(PluginError::Invalid(crate::i18n::tr!(
            "plugin_error.live_empty"
        )));
    }
    Ok(playlist)
}

#[cfg(test)]
mod live_m3u_tests;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{infrastructure::script::block_on, test_support};

    const PLUGIN: &str = r#"// ==NTVPlugin==
// @id demo-live
// @name 示例直播
// @version 1
// @api 2
// @provides live
// @field url url 地址
// ==/NTVPlugin==
export const live = {
  channels() {
    return {
      title: " 示例 ",
      channels: [
        { name: " 央视一套 ", group: " 央视 ", streams: [{ name: " 线路1 ", url: " https://a.com/1.m3u8 ", headers: { Referer: "https://a.com/" } }] },
        { name: "无地址", streams: [{ url: " " }] },
        "坏数据",
      ],
    };
  },
};"#;

    fn plugin(body: &str) -> PluginRef {
        test_support::plugin(body, &[("url", "https://a.com/tv.m3u")])
    }

    #[test]
    fn normalizes_live_playlist_and_drops_invalid_channels() {
        let playlist = block_on(channels(&plugin(PLUGIN), Services::offline())).unwrap();
        assert_eq!(playlist.title.as_deref(), Some("示例"));
        assert_eq!(playlist.channels.len(), 1);
        let channel = &playlist.channels[0];
        assert_eq!(channel.name, "央视一套");
        assert_eq!(channel.group.as_deref(), Some("央视"));
        assert_eq!(channel.streams.len(), 1);
        assert_eq!(channel.streams[0].name.as_deref(), Some("线路1"));
        assert_eq!(channel.streams[0].url, "https://a.com/1.m3u8");
        assert_eq!(
            channel.streams[0]
                .headers
                .get("Referer")
                .map(String::as_str),
            Some("https://a.com/")
        );
    }

    #[test]
    fn empty_playlist_is_reported() {
        let empty = PLUGIN.replace(
            r#"channels: [
        { name: " 央视一套 ", group: " 央视 ", streams: [{ name: " 线路1 ", url: " https://a.com/1.m3u8 ", headers: { Referer: "https://a.com/" } }] },
        { name: "无地址", streams: [{ url: " " }] },
        "坏数据",
      ],"#,
            "channels: [],",
        );
        let err = block_on(channels(&plugin(&empty), Services::offline())).unwrap_err();
        assert!(matches!(err, PluginError::Invalid(_)), "{err}");
    }
}
