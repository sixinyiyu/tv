//! Music source use cases (`music` extension point): search, URL resolution, albums, artists,
//! top lists and lyrics.
//!
//! Each action calls the plugin export with the same name (`music.search`, `music.getMediaSource`,
//! `music.getAlbumInfo`, `music.getArtistWorks`, `music.getTopLists`, `music.getTopListDetail`,
//! `music.getLyric`). Results are normalized into domain types; `search` and `getMediaSource` are
//! required, the browse/lyrics actions are optional.

use serde_json::json;

use super::runtime::{self, PluginError, PluginRef};
use crate::{
    domain::{
        Capability, MusicItem, MusicLyric, MusicPage, MusicTopListGroup, Resolved,
        music::{
            album_page_from_value, invalid_export, media_source_url, page_from_value,
            top_groups_from_value,
        },
    },
    infrastructure::script::{ScriptError, Services},
};

async fn paged(
    plugin: &PluginRef,
    export: &str,
    args: &[serde_json::Value],
    services: Services,
) -> Result<MusicPage, PluginError> {
    let value = runtime::call(plugin, Capability::Music, export, args, services).await?;
    page_from_value(value).ok_or_else(|| invalid_export(export))
}

/// Searches a music source. `kind` is `"music"`, `"album"` or `"artist"`.
pub async fn search(
    plugin: &PluginRef,
    services: Services,
    keyword: &str,
    page: u32,
    kind: &str,
) -> Result<MusicPage, PluginError> {
    paged(
        plugin,
        "search",
        &[json!(keyword.trim()), json!(page.max(1)), json!(kind)],
        services,
    )
    .await
}

/// Resolves a track to a playable `http(s)` URL and headers (`music.getMediaSource`).
pub async fn get_media_source(
    plugin: &PluginRef,
    services: Services,
    item: &MusicItem,
    quality: &str,
) -> Result<Resolved, PluginError> {
    let item = serde_json::to_value(item).map_err(|e| PluginError::Invalid(e.to_string()))?;
    let value = runtime::call(
        plugin,
        Capability::Music,
        "getMediaSource",
        &[item, json!(quality)],
        services,
    )
    .await?;
    media_source_url(value).ok_or_else(|| invalid_export("getMediaSource"))
}

/// Albums tracks for `getAlbumInfo`; an absent export gives an empty page.
pub async fn album_info(
    plugin: &PluginRef,
    services: Services,
    item: &MusicItem,
) -> Result<MusicPage, PluginError> {
    let item = serde_json::to_value(item).map_err(|e| PluginError::Invalid(e.to_string()))?;
    match runtime::call(plugin, Capability::Music, "getAlbumInfo", &[item], services).await {
        Err(PluginError::Script(ScriptError::MissingExport(_))) => Ok(MusicPage::default()),
        Ok(value) => album_page_from_value(value).ok_or_else(|| invalid_export("getAlbumInfo")),
        Err(error) => Err(error),
    }
}

/// An artist's works (`getArtistWorks(item, page)`); an absent export gives an empty page.
pub async fn artist_works(
    plugin: &PluginRef,
    services: Services,
    item: &MusicItem,
    page: u32,
) -> Result<MusicPage, PluginError> {
    let item = serde_json::to_value(item).map_err(|e| PluginError::Invalid(e.to_string()))?;
    match runtime::call(
        plugin,
        Capability::Music,
        "getArtistWorks",
        &[item, json!(page.max(1))],
        services,
    )
    .await
    {
        Err(PluginError::Script(ScriptError::MissingExport(_))) => Ok(MusicPage::default()),
        Ok(value) => page_from_value(value).ok_or_else(|| invalid_export("getArtistWorks")),
        Err(error) => Err(error),
    }
}

/// The source's top-list groups (`getTopLists()`); an absent export gives no groups.
pub async fn top_lists(
    plugin: &PluginRef,
    services: Services,
) -> Result<Vec<MusicTopListGroup>, PluginError> {
    match runtime::call(plugin, Capability::Music, "getTopLists", &[], services).await {
        Err(PluginError::Script(ScriptError::MissingExport(_))) => Ok(Vec::new()),
        Ok(value) => Ok(top_groups_from_value(value)),
        Err(error) => Err(error),
    }
}

/// One top list's tracks (`getTopListDetail(item)`); an absent export gives an empty page.
pub async fn top_list_detail(
    plugin: &PluginRef,
    services: Services,
    item: &MusicItem,
) -> Result<MusicPage, PluginError> {
    let item = serde_json::to_value(item).map_err(|e| PluginError::Invalid(e.to_string()))?;
    match runtime::call(
        plugin,
        Capability::Music,
        "getTopListDetail",
        &[item],
        services,
    )
    .await
    {
        Err(PluginError::Script(ScriptError::MissingExport(_))) => Ok(MusicPage::default()),
        Ok(value) => album_page_from_value(value).ok_or_else(|| invalid_export("getTopListDetail")),
        Err(error) => Err(error),
    }
}

/// A track's lyrics (`getLyric(item)`); an absent export or null result gives `None`.
pub async fn lyric(
    plugin: &PluginRef,
    services: Services,
    item: &MusicItem,
) -> Result<Option<MusicLyric>, PluginError> {
    let item = serde_json::to_value(item).map_err(|e| PluginError::Invalid(e.to_string()))?;
    match runtime::call(plugin, Capability::Music, "getLyric", &[item], services).await {
        Err(PluginError::Script(ScriptError::MissingExport(_))) => Ok(None),
        Ok(serde_json::Value::Null) => Ok(None),
        Ok(value) => serde_json::from_value::<MusicLyric>(value)
            .map(|lyric| Some(lyric.normalize()))
            .map_err(|e| PluginError::Invalid(e.to_string())),
        Err(error) => Err(error),
    }
}

/// Tests a music source instance via `music.validate()` (passing when absent).
pub async fn validate(
    plugin: &PluginRef,
    services: Services,
) -> Result<Option<std::collections::BTreeMap<String, String>>, PluginError> {
    runtime::validate(plugin, runtime::Scope::Instance, services).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{infrastructure::script::block_on, test_support};

    const PLUGIN: &str = r#"// ==NTVPlugin==
// @id demo-music
// @name 示例音乐
// @version 1
// @api 2
// @provides music
// @field site url 站点
// ==/NTVPlugin==
export const music = {
  search(keyword, page, kind) {
    return { items: [
      { id: "1", title: config.site + keyword, artist: "歌手", duration: "03:20", extra: { bvid: "BV1", cid: 7 } },
      { id: "", title: "无 id" },
      "坏数据",
    ], hasMore: page < 2 };
  },
  getMediaSource(item, quality) {
    if (!item.extra || item.extra.bvid !== "BV1") throw new Error("missing extra");
    return { url: "https://a.com/" + quality + ".m4a", headers: { Referer: "https://a.com/" } };
  },
  getAlbumInfo(item) { return { musicList: [{ id: "2", title: "专辑曲目" }] }; },
  getArtistWorks(item, page) { return { items: [{ id: "3", title: "作品" }], hasMore: false }; },
  getTopLists() { return [{ title: "榜单", data: [{ id: "rank", title: "热歌" }] }]; },
  getTopListDetail(item) { return { musicList: [{ id: "4", title: item.title + "曲目" }] }; },
  getLyric(item) { return { rawLrc: "[00:00]歌词" }; },
};"#;

    fn plugin() -> PluginRef {
        test_support::plugin(PLUGIN, &[("site", "甲：")])
    }

    #[test]
    fn search_normalizes_items_and_keeps_extra() {
        let page = block_on(search(&plugin(), Services::offline(), " 歌 ", 1, "music")).unwrap();
        assert!(page.has_more);
        assert_eq!(page.items.len(), 1);
        let item = &page.items[0];
        assert_eq!(item.title, "甲：歌");
        assert_eq!(item.duration, Some(200));
        assert_eq!(item.extra["cid"], json!(7));
    }

    #[test]
    fn media_source_receives_item_extra_and_validates_url() {
        let page = block_on(search(&plugin(), Services::offline(), "歌", 1, "music")).unwrap();
        let resolved = block_on(get_media_source(
            &plugin(),
            Services::offline(),
            &page.items[0],
            "high",
        ))
        .unwrap();
        assert_eq!(resolved.url, "https://a.com/high.m4a");
        assert_eq!(resolved.headers["Referer"], "https://a.com/");
    }

    #[test]
    fn optional_music_actions_return_normalized_results() {
        let p = plugin();
        let item = MusicItem {
            id: "a".to_owned(),
            title: "热歌".to_owned(),
            ..MusicItem::default()
        };
        assert_eq!(
            block_on(album_info(&p, Services::offline(), &item))
                .unwrap()
                .items[0]
                .title,
            "专辑曲目"
        );
        assert_eq!(
            block_on(artist_works(&p, Services::offline(), &item, 1))
                .unwrap()
                .items[0]
                .title,
            "作品"
        );
        let groups = block_on(top_lists(&p, Services::offline())).unwrap();
        assert_eq!(groups[0].items[0].id, "rank");
        assert_eq!(
            block_on(top_list_detail(&p, Services::offline(), &item))
                .unwrap()
                .items[0]
                .title,
            "热歌曲目"
        );
        assert_eq!(
            block_on(lyric(&p, Services::offline(), &item))
                .unwrap()
                .unwrap()
                .raw_lrc
                .as_deref(),
            Some("[00:00]歌词")
        );
    }

    #[test]
    fn missing_optional_exports_are_empty() {
        let p = test_support::plugin(
            "// ==NTVPlugin==\n// @id m\n// @name M\n// @version 1\n// @api 2\n// @provides music\n// ==/NTVPlugin==\nexport const music = { search() { return { items: [] }; } };",
            &[],
        );
        let item = MusicItem {
            id: "a".to_owned(),
            title: "A".to_owned(),
            ..MusicItem::default()
        };
        assert!(
            block_on(album_info(&p, Services::offline(), &item))
                .unwrap()
                .items
                .is_empty()
        );
        assert!(
            block_on(top_lists(&p, Services::offline()))
                .unwrap()
                .is_empty()
        );
        assert!(
            block_on(lyric(&p, Services::offline(), &item))
                .unwrap()
                .is_none()
        );
    }
}
