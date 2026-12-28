//! Playback source use cases (`source` extension point): instance validation, search, directory
//! browsing for the library, detail fetching, and per-source episode URL resolution.

use std::collections::{BTreeMap, HashSet};

use nsh_core::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::json;
use unicode_normalization::UnicodeNormalization;

use super::runtime::{self, PluginError, PluginRef};
use crate::i18n::tr;
use crate::{
    domain::{
        BrowsePage, Capability, RawBrowse, Resolved, SourceDetail, SourceItem, SourceKind,
        SourcePage,
    },
    infrastructure::script::{ScriptError, Services},
};

/// Maximum number of distinct search keywords a best-effort match tries per source.
pub const MAX_MATCH_KEYWORDS: usize = 4;

/// Minimum score an accepted candidate must reach (external ID matches bypass it).
pub const MIN_MATCH_SCORE: i32 = 90;

const ID_MATCH_SCORE: i32 = 200;
const PRIMARY_TITLE_SCORE: i32 = 70;
const ALIAS_TITLE_SCORE: i32 = 65;
const SAME_YEAR_SCORE: i32 = 25;
const NEAR_YEAR_SCORE: i32 = 10;
const SAME_KIND_SCORE: i32 = 15;
const PEOPLE_SCORE: i32 = 5;

/// Catalog-side identity hints used to score playback-source search results.
#[derive(Debug, Clone, Default, PartialEq, Eq, JsObject, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchTarget {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub original_title: Option<String>,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub year: Option<String>,
    #[serde(default)]
    pub kind: Option<SourceKind>,
    #[serde(default)]
    pub ids: BTreeMap<String, String>,
    #[serde(default)]
    pub people: Vec<String>,
}

/// The single best accepted search item for one playback source.
#[derive(Debug, Clone, PartialEq, JsObject, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceSearchCandidate {
    /// Position of the source in the request's `sources` array.
    pub source_index: u32,
    /// Keyword that produced the returned item.
    pub keyword: String,
    pub item: SourceItem,
    pub score: i32,
}

fn normalize_name(value: &str) -> String {
    value
        .nfkc()
        .collect::<String>()
        .to_lowercase()
        .chars()
        .filter(|ch| !is_name_separator(*ch))
        .collect()
}

fn is_name_separator(ch: char) -> bool {
    ch.is_whitespace()
        || ch == '\u{feff}'
        || matches!(
            ch,
            '-' | '_'
                | ':'
                | '：'
                | '·'
                | '.'
                | ','
                | '，'
                | '。'
                | '!'
                | '！'
                | '?'
                | '？'
                | '\''
                | '"'
                | '“'
                | '”'
                | '‘'
                | '’'
                | '('
                | ')'
                | '（'
                | '）'
                | '【'
                | '】'
                | '《'
                | '》'
                | '<'
                | '>'
                | '['
                | ']'
        )
}

fn normalize_id(value: &str) -> String {
    value.trim().to_lowercase()
}

fn parse_year(value: Option<&str>) -> Option<i32> {
    let bytes = value?.as_bytes();
    if bytes.len() < 4 {
        return None;
    }
    for index in 0..=bytes.len() - 4 {
        let window = &bytes[index..index + 4];
        if (window.starts_with(b"19") || window.starts_with(b"20"))
            && window[2..].iter().all(u8::is_ascii_digit)
        {
            return std::str::from_utf8(window).ok()?.parse().ok();
        }
    }
    None
}

/// Scores one search result, returning `None` when it must not be accepted.
///
/// Hard rejections: trailers/extras, movie-vs-tv conflicts, unrelated titles, conflicting external
/// IDs, and years more than one apart. Exact title (or original title/alias) and an external ID are
/// the only identity anchors; mere containment never matches.
pub fn score_source_item(target: &MatchTarget, item: &SourceItem) -> Option<i32> {
    let item_kind = item.kind;
    if item_kind == Some(SourceKind::Extra) {
        return None;
    }
    if let (Some(target_kind), Some(kind)) = (target.kind, item_kind)
        && target_kind != kind
    {
        return None;
    }

    let mut id_matched = false;
    let mut id_conflict = false;
    for (key, value) in &target.ids {
        let Some(other) = item.ids.get(key) else {
            continue;
        };
        if normalize_id(value) == normalize_id(other) {
            id_matched = true;
            break;
        }
        id_conflict = true;
    }
    if id_conflict && !id_matched {
        return None;
    }

    let primary = normalize_name(&target.title);
    let alternates: HashSet<String> =
        std::iter::once(target.original_title.as_deref().unwrap_or(""))
            .chain(target.aliases.iter().map(String::as_str))
            .map(normalize_name)
            .filter(|name| !name.is_empty())
            .collect();
    let names: HashSet<String> = std::iter::once(item.title.as_str())
        .chain(item.aliases.iter().map(String::as_str))
        .map(normalize_name)
        .filter(|name| !name.is_empty())
        .collect();
    let mut title_score = 0;
    let mut exact_title = false;
    if !primary.is_empty() && names.contains(&primary) {
        title_score = PRIMARY_TITLE_SCORE;
        exact_title = true;
    } else if names.iter().any(|name| alternates.contains(name)) {
        title_score = ALIAS_TITLE_SCORE;
        exact_title = true;
    } else if !id_matched {
        // A containment relation (for example “流浪地球” vs “流浪地球2”) is not an identity anchor.
        return None;
    }

    let target_year = parse_year(target.year.as_deref());
    let item_year = parse_year(item.year.as_deref());
    let mut year_score = 0;
    if let (Some(target_year), Some(item_year)) = (target_year, item_year) {
        let difference = (target_year - item_year).abs();
        if difference > 1 && !id_matched {
            return None;
        }
        if difference == 0 {
            year_score = SAME_YEAR_SCORE;
        } else if difference == 1 {
            year_score = NEAR_YEAR_SCORE;
        }
    }

    let mut score = if id_matched {
        ID_MATCH_SCORE
    } else {
        title_score + year_score
    };
    if !id_matched && !exact_title {
        return None;
    }
    if let (Some(target_kind), Some(kind)) = (target.kind, item_kind)
        && target_kind == kind
    {
        score += SAME_KIND_SCORE;
    }

    let people: HashSet<String> = target
        .people
        .iter()
        .map(|name| normalize_name(name))
        .filter(|name| !name.is_empty())
        .collect();
    let overlap = item
        .people
        .iter()
        .filter(|name| {
            let normalized = normalize_name(name);
            !normalized.is_empty() && people.contains(&normalized)
        })
        .count() as i32;
    score += overlap.min(2) * PEOPLE_SCORE;

    if !id_matched && score < MIN_MATCH_SCORE {
        return None;
    }
    Some(score)
}

/// Picks the single highest-confidence item, ignoring ties between distinct items.
pub fn pick_source_match(target: &MatchTarget, items: &[SourceItem]) -> Option<(SourceItem, i32)> {
    let mut best: Option<(&SourceItem, i32)> = None;
    let mut ambiguous = false;
    for item in items {
        let Some(score) = score_source_item(target, item) else {
            continue;
        };
        match best {
            None => {
                best = Some((item, score));
                ambiguous = false;
            }
            Some((best_item, best_score)) => {
                if score > best_score {
                    best = Some((item, score));
                    ambiguous = false;
                } else if score == best_score && item.id != best_item.id {
                    ambiguous = true;
                }
            }
        }
    }
    if ambiguous {
        return None;
    }
    best.map(|(item, score)| (item.clone(), score))
}

/// Trims, drops empty entries, removes duplicates, and caps the keyword list.
pub fn normalize_match_keywords(keywords: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for keyword in keywords {
        let trimmed = keyword.trim();
        if trimmed.is_empty() || out.iter().any(|existing| existing == trimmed) {
            continue;
        }
        out.push(trimmed.to_owned());
        if out.len() == MAX_MATCH_KEYWORDS {
            break;
        }
    }
    out
}

/// Tries `keywords` in order on one playback source until a search yields items.
///
/// Empty results and per-keyword failures fall through to the next keyword; a non-empty page is
/// scored here and only its single best accepted item is returned, keeping the TS boundary small.
/// The caller sets `source_index`.
pub async fn search_effort(
    plugin: &PluginRef,
    services: Services,
    keywords: &[String],
    target: &MatchTarget,
    page: u32,
) -> Result<Option<SourceSearchCandidate>, PluginError> {
    let started = std::time::Instant::now();
    let budget = services.deadline;
    for keyword in keywords {
        let remaining = budget.saturating_sub(started.elapsed());
        if remaining.is_zero() {
            break;
        }
        let mut attempt = services.clone();
        attempt.deadline = remaining;
        match search(plugin, attempt, keyword, page).await {
            Ok(result) if !result.items.is_empty() => {
                return Ok(
                    pick_source_match(target, &result.items).map(|(item, score)| {
                        SourceSearchCandidate {
                            source_index: 0,
                            keyword: keyword.clone(),
                            item,
                            score,
                        }
                    }),
                );
            }
            Ok(_) => {}
            Err(PluginError::Script(ScriptError::Cancelled)) => break,
            Err(_) => {}
        }
    }
    Ok(None)
}

pub async fn validate(
    plugin: &PluginRef,
    services: Services,
) -> Result<Option<BTreeMap<String, String>>, PluginError> {
    runtime::validate(plugin, runtime::Scope::Instance, services).await
}

pub async fn search(
    plugin: &PluginRef,
    services: Services,
    keyword: &str,
    page: u32,
) -> Result<SourcePage, PluginError> {
    let keyword = keyword.trim();
    if keyword.is_empty() {
        return Ok(SourcePage::default());
    }
    let (items, has_more) = runtime::paged(
        plugin,
        Capability::Source,
        "search",
        &[json!(keyword), json!(page.max(1))],
        services,
        SourceItem::normalize,
    )
    .await?;
    Ok(SourcePage { items, has_more })
}

pub async fn browse(
    plugin: &PluginRef,
    services: Services,
    path: &str,
) -> Result<Option<BrowsePage>, PluginError> {
    let raw = match runtime::call_typed::<Option<RawBrowse>>(
        plugin,
        Capability::Source,
        "browse",
        &[json!(path.trim())],
        services,
    )
    .await
    {
        Err(PluginError::Script(ScriptError::MissingExport(_))) => return Ok(None),
        other => other?,
    };
    Ok(Some(
        raw.map_or_else(BrowsePage::default, RawBrowse::normalize),
    ))
}

pub async fn detail(
    plugin: &PluginRef,
    services: Services,
    id: &str,
) -> Result<Option<SourceDetail>, PluginError> {
    match runtime::call_typed::<Option<SourceDetail>>(
        plugin,
        Capability::Source,
        "detail",
        &[json!(id)],
        services,
    )
    .await?
    {
        None => Ok(None),
        Some(detail) => detail
            .normalize()
            .map(Some)
            .ok_or_else(|| PluginError::Invalid(tr!("plugin_error.source_detail"))),
    }
}

pub async fn resolve(
    plugin: &PluginRef,
    services: Services,
    url: &str,
) -> Result<Option<Resolved>, PluginError> {
    runtime::resolve(plugin, Capability::Source, services, url).await
}

#[cfg(test)]
mod maccms_tests;
#[cfg(test)]
mod webdav_tests;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{infrastructure::script::block_on, test_support};

    fn plugin(body: &str, site: &str) -> PluginRef {
        test_support::plugin(
            format!(
                "// ==NTVPlugin==\n// @id demo-source\n// @name 示例源\n// @version 1\n// @api 2\n// @provides source\n// @field site text 站点\n// ==/NTVPlugin==\n{body}"
            ),
            &[("site", site)],
        )
    }

    #[test]
    fn search_uses_instance_config_and_drops_invalid_items() {
        let p = plugin(
            r#"export const source = { search(kw, page) { return { hasMore: page < 2, items: [
                { id: 1, title: config.site + kw, year: 2020 },
                { id: "", title: "无 id" },
                "不是对象",
            ] }; } };"#,
            "甲站：",
        );
        let page = block_on(search(&p, Services::offline(), " 片 ", 1)).unwrap();
        assert!(page.has_more);
        assert_eq!(page.items.len(), 1);
        assert_eq!(page.items[0].title, "甲站：片");
        assert_eq!(page.items[0].year.as_deref(), Some("2020"));
        assert!(
            block_on(search(&plugin("", "x"), Services::offline(), " ", 1))
                .unwrap()
                .items
                .is_empty()
        );
    }

    #[test]
    fn match_keywords_are_trimmed_deduplicated_and_capped() {
        let keywords = vec![
            "  片  ".to_owned(),
            String::new(),
            "片".to_owned(),
            "原名".to_owned(),
            "别名".to_owned(),
            "第四".to_owned(),
            "第五".to_owned(),
        ];
        assert_eq!(
            normalize_match_keywords(&keywords),
            vec!["片", "原名", "别名", "第四"]
        );
    }

    fn item(id: &str, title: &str, year: Option<&str>, kind: Option<SourceKind>) -> SourceItem {
        SourceItem {
            id: id.to_owned(),
            title: title.to_owned(),
            year: year.map(str::to_owned),
            kind,
            ..SourceItem::default()
        }
    }

    fn target(title: &str, year: &str, kind: SourceKind) -> MatchTarget {
        MatchTarget {
            title: title.to_owned(),
            year: Some(year.to_owned()),
            kind: Some(kind),
            ..MatchTarget::default()
        }
    }

    #[test]
    fn search_effort_falls_back_until_items_and_ignores_failures() {
        let p = plugin(
            r#"export const source = { search(kw) {
                if (kw === "报错") throw new Error("boom");
                if (kw === "空") return { items: [] };
                if (kw === "别名") return { hasMore: true, items: [{ id: "7", title: "片7", year: 2020 }] };
                return { items: [{ id: "9", title: "其他" }] };
            } };"#,
            "x",
        );
        let target = MatchTarget {
            title: "片7".to_owned(),
            year: Some("2020".to_owned()),
            ..MatchTarget::default()
        };
        let keywords = vec![
            "报错".to_owned(),
            "空".to_owned(),
            "别名".to_owned(),
            "之后".to_owned(),
        ];
        let hit = block_on(search_effort(
            &p,
            Services::offline(),
            &keywords,
            &target,
            1,
        ))
        .unwrap()
        .expect("fallback keyword should match");
        assert_eq!(hit.keyword, "别名");
        assert_eq!(hit.item.id, "7");
        assert!(hit.score >= MIN_MATCH_SCORE);
        assert!(
            block_on(search_effort(
                &p,
                Services::offline(),
                &["报错".to_owned(), "空".to_owned()],
                &target,
                1,
            ))
            .unwrap()
            .is_none()
        );
    }

    #[test]
    fn scoring_accepts_exact_title_and_rejects_conflicts() {
        let target = target("流浪地球", "2019", SourceKind::Movie);
        assert!(
            score_source_item(
                &target,
                &item("a", "流浪地球", Some("2019"), Some(SourceKind::Movie)),
            )
            .is_some()
        );
        assert!(
            score_source_item(
                &target,
                &item("a", "流浪地球", Some("2023"), Some(SourceKind::Movie)),
            )
            .is_none()
        );
        assert!(
            score_source_item(
                &target,
                &item("a", "流浪地球", Some("2019"), Some(SourceKind::Tv)),
            )
            .is_none()
        );
        assert!(
            score_source_item(
                &target,
                &item("a", "流浪地球", Some("2019"), Some(SourceKind::Extra)),
            )
            .is_none()
        );
        assert!(
            score_source_item(
                &target,
                &item("a", "流浪地球2", Some("2019"), Some(SourceKind::Movie)),
            )
            .is_none()
        );
    }

    #[test]
    fn scoring_accepts_original_title_aliases_and_external_ids() {
        let foreign = MatchTarget {
            title: "肖申克的救赎".to_owned(),
            original_title: Some("The Shawshank Redemption".to_owned()),
            year: Some("1994".to_owned()),
            kind: Some(SourceKind::Movie),
            ..MatchTarget::default()
        };
        let mut candidate = item("a", "刺激1995", Some("1994"), Some(SourceKind::Movie));
        candidate
            .aliases
            .push("The Shawshank Redemption".to_owned());
        assert!(score_source_item(&foreign, &candidate).is_some());

        let mut by_id = target("流浪地球", "2019", SourceKind::Movie);
        by_id.ids.insert("douban".to_owned(), "1292052".to_owned());
        let mut translated = item("b", "月黑高飞", None, Some(SourceKind::Movie));
        translated
            .ids
            .insert("douban".to_owned(), "1292052".to_owned());
        assert!(score_source_item(&by_id, &translated).is_some());

        let mut conflicting = item("c", "流浪地球", Some("2019"), Some(SourceKind::Movie));
        conflicting
            .ids
            .insert("douban".to_owned(), "999".to_owned());
        assert!(score_source_item(&by_id, &conflicting).is_none());
    }

    #[test]
    fn scoring_requires_enough_evidence_when_year_or_kind_is_missing() {
        let target = target("流浪地球", "2019", SourceKind::Movie);
        assert!(
            score_source_item(
                &target,
                &item("a", "流浪地球", None, Some(SourceKind::Movie)),
            )
            .is_none()
        );
        assert!(score_source_item(&target, &item("b", "流浪地球", Some("2019"), None),).is_some());
    }

    #[test]
    fn pick_source_match_prefers_best_and_ignores_ambiguous_ties() {
        let target = target("流浪地球", "2019", SourceKind::Movie);
        let items = vec![
            item("near", "流浪地球", Some("2020"), Some(SourceKind::Movie)),
            item("exact", "流浪地球", Some("2019"), Some(SourceKind::Movie)),
        ];
        let (picked, score) = pick_source_match(&target, &items).expect("best item");
        assert_eq!(picked.id, "exact");
        assert!(score > 100);

        let tied = vec![
            item("a", "流浪地球", Some("2019"), Some(SourceKind::Movie)),
            item("b", "流浪地球", Some("2019"), Some(SourceKind::Movie)),
        ];
        assert!(pick_source_match(&target, &tied).is_none());
    }

    #[test]
    fn pick_source_match_reduces_a_large_page_to_one_item() {
        let target = target("流浪地球", "2019", SourceKind::Movie);
        let mut items: Vec<SourceItem> = (0..5000)
            .map(|index| {
                item(
                    &format!("noise-{index}"),
                    &format!("无关作品{index}"),
                    Some("2019"),
                    Some(SourceKind::Movie),
                )
            })
            .collect();
        items.push(item(
            "hit",
            "流浪地球",
            Some("2019"),
            Some(SourceKind::Movie),
        ));
        let (picked, _) = pick_source_match(&target, &items).expect("best item");
        assert_eq!(picked.id, "hit");
    }

    #[test]
    fn source_resolves_its_own_urls() {
        let p = plugin(
            r#"export const source = { resolve(url) {
                if (url === "fid:none") return null;
                if (url === "fid:bad") return { url: "fid:still-not-media" };
                return { url: "https://cdn.example/" + url.slice(4) + "?sign=" + config.site, headers: { Cookie: "a=1" }, connections: 4 };
            } };"#,
            "s",
        );
        let r = block_on(resolve(&p, Services::offline(), " fid:9 "))
            .unwrap()
            .unwrap();
        assert_eq!(r.url, "https://cdn.example/9?sign=s");
        assert_eq!(
            (r.headers["Cookie"].as_str(), r.connections),
            ("a=1", Some(4))
        );
        assert!(
            block_on(resolve(&p, Services::offline(), "fid:none"))
                .unwrap()
                .is_none()
        );
        let e = block_on(resolve(&p, Services::offline(), "fid:bad")).unwrap_err();
        assert!(e.to_string().contains("http(s)"), "{e}");
        let none = plugin("export const source = {};", "s");
        assert!(block_on(resolve(&none, Services::offline(), "fid:1")).is_err());
    }

    #[test]
    fn detail_normalization_and_format_errors() {
        let p = plugin(
            r#"export const source = { detail(id) {
                if (id === "none") return null;
                if (id === "bad") return { title: "缺 id" };
                return { id, title: "片", lines: [{ name: "线路", episodes: [{ name: "1", url: "https://a.com/1.m3u8" }] }] };
            } };"#,
            "x",
        );
        let d = block_on(detail(&p, Services::offline(), "7"))
            .unwrap()
            .unwrap();
        assert!(d.lines[0].playable);
        assert!(
            block_on(detail(&p, Services::offline(), "none"))
                .unwrap()
                .is_none()
        );
        let e = block_on(detail(&p, Services::offline(), "bad")).unwrap_err();
        assert!(e.to_string().starts_with("插件返回的数据无效"), "{e}");
    }

    #[test]
    fn plugin_without_source_capability_is_refused() {
        let p = PluginRef {
            source: "// ==NTVPlugin==\n// @id c\n// @name c\n// @version 1\n// @api 2\n// @provides catalog\n// ==/NTVPlugin==\nexport const catalog = { search() { return { items: [] }; } };".to_owned(),
            ..Default::default()
        };
        let e = block_on(search(&p, Services::offline(), "x", 1)).unwrap_err();
        assert_eq!(e, PluginError::Unsupported(Capability::Source));
    }

    #[test]
    fn source_without_browse_is_not_in_library() {
        let p = plugin(
            "export const source = { search() { return { items: [], hasMore: false }; }, detail() { return null; } };",
            "x",
        );
        assert!(
            block_on(browse(&p, Services::offline(), ""))
                .unwrap()
                .is_none()
        );
    }
}
