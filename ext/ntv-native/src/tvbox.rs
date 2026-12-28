//! Native TVBox single-store / multi-store config importer.
//!
//! Fetches config URLs concurrently through the app's HTTP stack (following redirects, with the
//! host's request timeout), parses JSONC, expands top-level `urls` stores, keeps only MacCMS
//! `type: 0/1` sites with an HTTP(S) API, extracts lightweight `lives` entry metadata without
//! fetching any live playlist, and de-duplicates sites/lives by normalized URL.

use std::{
    collections::{HashSet, VecDeque},
    rc::Rc,
};

use base64::Engine;
use futures::future::join_all;
use nsh_core::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use url::Url;

use crate::infrastructure::{
    http::Request,
    script::{Fetcher, Services, cancel::CancelToken},
    worker,
};

const MAX_CONFIG_BYTES: usize = 8 * 1024 * 1024;
const MAX_CONFIGS: usize = 64;
const FETCH_CONCURRENCY: usize = 8;
const MAX_REDIRECTS: usize = 5;

#[derive(Debug, Clone, PartialEq, Eq, JsObject, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TvBoxSite {
    pub name: String,
    pub api: String,
    #[prop(rename = "type")]
    #[serde(rename = "type")]
    pub kind: u32,
}

/// One TVBox `lives[]` entry: playlist metadata only, never fetched during config import.
#[derive(Debug, Clone, PartialEq, Eq, JsObject, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TvBoxLive {
    pub name: String,
    pub url: String,
    #[prop(rename = "type")]
    #[serde(rename = "type")]
    pub kind: u32,
    pub ua: Option<String>,
    pub epg: Option<String>,
    pub logo: Option<String>,
    pub player_type: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, JsObject, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TvBoxStoreFailure {
    pub url: String,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, Eq, JsObject, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TvBoxProbe {
    pub id: String,
    pub has_items: bool,
    pub ok: bool,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, JsObject, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TvBoxFetchResult {
    pub sites: Vec<TvBoxSite>,
    pub lives: Vec<TvBoxLive>,
    pub has_live: bool,
    pub stores: usize,
    pub skipped: usize,
    pub total: usize,
    pub store_failures: Vec<TvBoxStoreFailure>,
}

/// Native TVBox config importer exposed to TSX (`TvBox.fetchSites`).
#[module]
pub struct TvBox;

#[module]
impl TvBox {
    /// Probes catalog list IDs (`latest`, `type:<id>`) concurrently and reports whether each returns items.
    pub async fn probe_channels(api: String, ids: Vec<String>) -> Result<Vec<TvBoxProbe>, String> {
        let base = normalize_api(&api)?;
        let work = move |services: Services| -> futures::future::LocalBoxFuture<
            'static,
            Result<Vec<TvBoxProbe>, String>,
        > {
            Box::pin(async move { probe_channels_inner(base, ids, services.fetcher).await })
        };
        worker::start(nsh_core::data_dir());
        worker::run(
            "tvbox.probe_channels".to_owned(),
            crate::infrastructure::http::engine(),
            CancelToken::default(),
            work,
        )
        .await?
    }

    /// Downloads a TVBox single/multi-store config and returns normalized `type: 0/1` sites plus
    /// lightweight `lives` metadata. Live playlist URLs are never requested here.
    pub async fn fetch_sites(url: String) -> Result<TvBoxFetchResult, String> {
        let start = url.trim().to_owned();
        if !is_http_url(&start) {
            return Err("invalid_url".to_owned());
        }
        let work = move |services: Services| -> futures::future::LocalBoxFuture<
            'static,
            Result<TvBoxFetchResult, String>,
        > {
            Box::pin(async move { fetch_sites_inner(start, services.fetcher).await })
        };
        worker::start(nsh_core::data_dir());
        worker::run(
            "tvbox.fetch_sites".to_owned(),
            crate::infrastructure::http::engine(),
            CancelToken::default(),
            work,
        )
        .await?
    }
}

fn is_http_url(text: &str) -> bool {
    let lower = text.trim().to_ascii_lowercase();
    lower.starts_with("http://") || lower.starts_with("https://")
}

fn error_text(error: crate::infrastructure::http::HttpError) -> String {
    error.to_string()
}

async fn fetch_text(fetcher: Rc<dyn Fetcher>, start: &str) -> Result<(String, String), String> {
    let mut current = start.trim().to_owned();
    for _ in 0..=MAX_REDIRECTS {
        let reply = fetcher
            .send(Request::get(
                current.clone(),
                vec![("User-Agent".to_owned(), "okhttp/4.12.0".to_owned())],
            ))
            .await
            .map_err(error_text)?;
        if (300..400).contains(&reply.status) {
            let location = reply
                .header("location")
                .ok_or_else(|| "redirect_without_location".to_owned())?;
            let next = Url::parse(&current)
                .ok()
                .and_then(|base| base.join(location).ok())
                .map(|url| url.to_string())
                .ok_or_else(|| "invalid_redirect".to_owned())?;
            if !is_http_url(&next) {
                return Err("invalid_redirect".to_owned());
            }
            current = next;
            continue;
        }
        if !(200..300).contains(&reply.status) {
            return Err(format!("HTTP {}", reply.status));
        }
        if reply.body.len() > MAX_CONFIG_BYTES {
            return Err("config_too_large".to_owned());
        }
        if let Some(text) = extract_image_config(&reply.body) {
            return Ok((text, current));
        }
        let text = String::from_utf8_lossy(&reply.body).into_owned();
        if text.trim().is_empty() {
            return Err("empty_config".to_owned());
        }
        return Ok((text, current));
    }
    Err("too_many_redirects".to_owned())
}

/// TVBox image configs (e.g. `饭太硬.cc/tv` and `.bmp` links) are a JPEG/BMP/PNG with the
/// base64-encoded JSON appended after the image bytes, separated by `**`.
fn extract_image_config(bytes: &[u8]) -> Option<String> {
    let is_image = bytes.starts_with(&[0xff, 0xd8])
        || bytes.starts_with(b"\x89PNG")
        || bytes.starts_with(b"BM")
        || bytes.starts_with(b"GIF8");
    if !is_image {
        return None;
    }
    let mut from = 0;
    while let Some(offset) = bytes[from..].windows(2).position(|w| w == b"**") {
        let tail_start = from + offset + 2;
        let compact: Vec<u8> = bytes[tail_start..]
            .iter()
            .copied()
            .filter(|b| !b.is_ascii_whitespace())
            .collect();
        if let Ok(decoded) = base64::engine::general_purpose::STANDARD
            .decode(&compact)
            .or_else(|_| base64::engine::general_purpose::STANDARD_NO_PAD.decode(&compact))
        {
            let text = String::from_utf8_lossy(&decoded)
                .trim_start_matches('\u{feff}')
                .trim()
                .to_owned();
            if text.starts_with('{') || text.starts_with('[') {
                return Some(text);
            }
        }
        from = tail_start;
    }
    None
}

/// Removes `//` / `/* */` comments outside JSON strings.
fn strip_json_comments(input: &str) -> String {
    let chars: Vec<char> = input.chars().collect();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    let mut in_string = false;
    let mut escaped = false;
    while i < chars.len() {
        let ch = chars[i];
        if in_string {
            out.push(ch);
            if escaped {
                escaped = false;
            } else if ch == '\\' {
                escaped = true;
            } else if ch == '"' {
                in_string = false;
            }
            i += 1;
            continue;
        }
        if ch == '"' {
            in_string = true;
            out.push(ch);
            i += 1;
            continue;
        }
        if ch == '/' && i + 1 < chars.len() && chars[i + 1] == '/' {
            i += 2;
            while i < chars.len() && chars[i] != '\n' && chars[i] != '\r' {
                i += 1;
            }
            if i < chars.len() {
                out.push(chars[i]);
                i += 1;
            }
            continue;
        }
        if ch == '/' && i + 1 < chars.len() && chars[i + 1] == '*' {
            i += 2;
            while i + 1 < chars.len() && !(chars[i] == '*' && chars[i + 1] == '/') {
                i += 1;
            }
            i = (i + 2).min(chars.len());
            continue;
        }
        out.push(ch);
        i += 1;
    }
    out
}

/// Removes trailing commas before `}` or `]` outside JSON strings.
fn strip_trailing_commas(input: &str) -> String {
    let chars: Vec<char> = input.chars().collect();
    let mut out = String::with_capacity(input.len());
    let mut in_string = false;
    let mut escaped = false;
    let mut i = 0;
    while i < chars.len() {
        let ch = chars[i];
        if in_string {
            out.push(ch);
            if escaped {
                escaped = false;
            } else if ch == '\\' {
                escaped = true;
            } else if ch == '"' {
                in_string = false;
            }
            i += 1;
            continue;
        }
        if ch == '"' {
            in_string = true;
            out.push(ch);
            i += 1;
            continue;
        }
        if ch == ',' {
            let mut j = i + 1;
            while j < chars.len() && chars[j].is_whitespace() {
                j += 1;
            }
            if j < chars.len() && (chars[j] == '}' || chars[j] == ']') {
                i += 1;
                continue;
            }
        }
        out.push(ch);
        i += 1;
    }
    out
}

fn parse_jsonc(text: &str) -> Result<Value, String> {
    let cleaned = strip_trailing_commas(&strip_json_comments(text.trim_start_matches('\u{feff}')));
    serde_json::from_str(&cleaned).map_err(|_| "invalid_tvbox_config".to_owned())
}

#[derive(Default)]
struct Extracted {
    sites: Vec<TvBoxSite>,
    lives: Vec<TvBoxLive>,
    stores: Vec<String>,
    skipped: usize,
    total: usize,
}

fn api_host(api: &str) -> String {
    Url::parse(api)
        .ok()
        .and_then(|url| url.host_str().map(str::to_owned))
        .unwrap_or_else(|| "TVBox".to_owned())
}

fn string_field(obj: &serde_json::Map<String, Value>, key: &str) -> Option<String> {
    obj.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_owned)
}

fn scalar_field(obj: &serde_json::Map<String, Value>, key: &str) -> Option<String> {
    match obj.get(key)? {
        Value::String(value) => {
            let trimmed = value.trim();
            (!trimmed.is_empty()).then(|| trimmed.to_owned())
        }
        Value::Number(value) => Some(value.to_string()),
        _ => None,
    }
}

fn resolve_live_url(base: Option<&Url>, raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let parsed = match Url::parse(trimmed) {
        Ok(url) => url,
        Err(_) => base?.join(trimmed).ok()?,
    };
    matches!(parsed.scheme(), "http" | "https").then(|| parsed.to_string())
}

fn canonical_live_url(raw: &str) -> String {
    match Url::parse(raw) {
        Ok(mut url) => {
            url.set_fragment(None);
            url.to_string()
        }
        Err(_) => raw.trim().to_owned(),
    }
}

fn extract_lives(raw: &Value, base: Option<&Url>, out: &mut Extracted) {
    let Some(lives) = raw.get("lives").and_then(Value::as_array) else {
        return;
    };
    for entry in lives {
        let Some(live) = entry.as_object() else {
            continue;
        };
        let Some(url) = live
            .get("url")
            .and_then(Value::as_str)
            .and_then(|value| resolve_live_url(base, value))
        else {
            continue;
        };
        let kind = live
            .get("type")
            .and_then(|value| {
                value
                    .as_u64()
                    .and_then(|number| u32::try_from(number).ok())
                    .or_else(|| {
                        value
                            .as_str()
                            .and_then(|text| text.trim().parse::<u32>().ok())
                    })
            })
            .unwrap_or(0);
        let raw_name = string_field(live, "name")
            .or_else(|| {
                Url::parse(&url)
                    .ok()
                    .and_then(|parsed| parsed.host_str().map(str::to_owned))
            })
            .unwrap_or_else(|| "TVBox".to_owned());
        let name: String = raw_name.chars().take(80).collect();
        out.lives.push(TvBoxLive {
            name,
            url,
            kind,
            ua: string_field(live, "ua"),
            epg: string_field(live, "epg"),
            logo: string_field(live, "logo"),
            player_type: scalar_field(live, "playerType"),
        });
    }
}

fn extract_config(raw: &Value, base: Option<&Url>) -> Extracted {
    let mut out = Extracted::default();
    if let Some(urls) = raw.get("urls").and_then(Value::as_array) {
        for entry in urls {
            let url = entry
                .as_str()
                .or_else(|| entry.get("url").and_then(Value::as_str))
                .map(str::trim)
                .filter(|u| !u.is_empty());
            if let Some(url) = url {
                out.stores.push(url.to_owned());
            }
        }
    }
    if let Some(sites) = raw.get("sites").and_then(Value::as_array) {
        for entry in sites {
            out.total += 1;
            let Some(site) = entry.as_object() else {
                out.skipped += 1;
                continue;
            };
            let kind = site.get("type").and_then(|v| {
                v.as_u64()
                    .and_then(|n| u32::try_from(n).ok())
                    .or_else(|| v.as_str().and_then(|s| s.trim().parse::<u32>().ok()))
            });
            if !matches!(kind, Some(0 | 1)) {
                out.skipped += 1;
                continue;
            }
            let api = site
                .get("api")
                .and_then(Value::as_str)
                .map(str::trim)
                .unwrap_or("");
            if !is_http_url(api) {
                out.skipped += 1;
                continue;
            }
            let raw_name = site
                .get("name")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|name| !name.is_empty())
                .map(str::to_owned)
                .unwrap_or_else(|| api_host(api));
            let name: String = raw_name.chars().take(80).collect();
            out.sites.push(TvBoxSite {
                name,
                api: api.to_owned(),
                kind: kind.unwrap_or(1),
            });
        }
    }
    extract_lives(raw, base, &mut out);
    out
}

fn canonical_api(raw: &str) -> String {
    let text = raw.trim();
    let cut = text.find(['?', '#']).map_or(text, |i| &text[..i]);
    if let Ok(url) = Url::parse(cut) {
        let segments: Vec<&str> = url
            .path_segments()
            .map(|parts| parts.filter(|part| !part.is_empty()).collect())
            .unwrap_or_default();
        let mut kept: Vec<&str> = segments.clone();
        if let Some(at) = kept
            .iter()
            .position(|segment| segment.eq_ignore_ascii_case("at"))
            .filter(|at| at + 1 < kept.len())
        {
            kept.drain(at..at + 2);
        }
        let host = url.host_str().unwrap_or("").to_ascii_lowercase();
        let host = match url.port() {
            Some(port) => format!("{host}:{port}"),
            None => host,
        };
        let path = if kept.is_empty() {
            "/".to_owned()
        } else {
            format!("/{}/", kept.join("/"))
        };
        format!("{}://{}{}", url.scheme().to_ascii_lowercase(), host, path)
    } else {
        format!("{}/", text.trim_end_matches('/').to_ascii_lowercase())
    }
}

async fn fetch_and_parse(fetcher: Rc<dyn Fetcher>, url: String) -> Result<Extracted, String> {
    let (text, final_url) = fetch_text(fetcher, &url).await?;
    let raw = parse_jsonc(&text)?;
    let base = Url::parse(&final_url).ok();
    Ok(extract_config(&raw, base.as_ref()))
}

fn normalize_api(raw: &str) -> Result<String, String> {
    let base = raw.trim().split(['?', '#']).next().unwrap_or("").trim();
    let mut url = Url::parse(base).map_err(|_| "invalid_url".to_owned())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("invalid_url".to_owned());
    }
    let segments: Vec<String> = url
        .path_segments()
        .map(|parts| {
            parts
                .filter(|part| !part.is_empty())
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default();
    let mut kept = Vec::new();
    let mut index = 0;
    while index < segments.len() {
        if segments[index].eq_ignore_ascii_case("at") && index + 1 < segments.len() {
            index += 2;
            continue;
        }
        kept.push(segments[index].clone());
        index += 1;
    }
    let path = if kept.is_empty() {
        "/".to_owned()
    } else {
        format!("/{}/", kept.join("/"))
    };
    url.set_path(&path);
    url.set_query(None);
    url.set_fragment(None);
    Ok(url.to_string())
}

fn list_query(base: &str, action: &str, id: &str) -> String {
    let type_id = id
        .strip_prefix("type:")
        .or_else(|| id.strip_prefix("type-"))
        .filter(|value| !value.is_empty() && value.chars().all(|ch| ch.is_ascii_digit()));
    match type_id {
        Some(type_id) => format!("{base}?ac={action}&t={type_id}&pg=1"),
        None => format!("{base}?ac={action}&pg=1"),
    }
}

fn has_items(text: &str) -> Result<bool, String> {
    let trimmed = text.trim_start_matches('\u{feff}').trim_start();
    if trimmed.starts_with('{') {
        let value: Value =
            serde_json::from_str(trimmed).map_err(|_| "invalid_response".to_owned())?;
        if let Some(code) = value.get("code").and_then(Value::as_i64)
            && code != 1
        {
            return Err(format!("code {code}"));
        }
        return Ok(value
            .get("list")
            .and_then(Value::as_array)
            .is_some_and(|items| !items.is_empty()));
    }
    if trimmed.starts_with('<') {
        return Ok(trimmed.contains("<video"));
    }
    Err("invalid_response".to_owned())
}

async fn probe_one(fetcher: Rc<dyn Fetcher>, base: &str, id: String) -> TvBoxProbe {
    let mut saw_valid = false;
    let mut last_error = None;
    for action in ["videolist", "detail"] {
        let url = list_query(base, action, &id);
        match fetch_text(fetcher.clone(), &url).await {
            Ok((text, _)) => match has_items(&text) {
                Ok(true) => {
                    return TvBoxProbe {
                        id,
                        has_items: true,
                        ok: true,
                        reason: None,
                    };
                }
                Ok(false) => saw_valid = true,
                Err(reason) => last_error = Some(reason),
            },
            Err(reason) => last_error = Some(reason),
        }
    }
    TvBoxProbe {
        id,
        has_items: false,
        ok: saw_valid,
        reason: if saw_valid { None } else { last_error },
    }
}

async fn probe_channels_inner(
    base: String,
    ids: Vec<String>,
    fetcher: Rc<dyn Fetcher>,
) -> Result<Vec<TvBoxProbe>, String> {
    let mut out = Vec::with_capacity(ids.len());
    for batch in ids.chunks(FETCH_CONCURRENCY) {
        let results = join_all(batch.iter().map(|id| {
            let fetcher = fetcher.clone();
            let base = base.clone();
            let id = id.clone();
            async move { probe_one(fetcher, &base, id).await }
        }))
        .await;
        out.extend(results);
    }
    Ok(out)
}

async fn fetch_sites_inner(
    start: String,
    fetcher: Rc<dyn Fetcher>,
) -> Result<TvBoxFetchResult, String> {
    let mut queue = VecDeque::from([start.clone()]);
    let mut visited: HashSet<String> = HashSet::new();
    let mut raw_sites: Vec<TvBoxSite> = Vec::new();
    let mut raw_lives: Vec<TvBoxLive> = Vec::new();
    let mut store_failures: Vec<TvBoxStoreFailure> = Vec::new();
    let mut stores = 0usize;
    let mut skipped = 0usize;
    let mut total = 0usize;

    while !queue.is_empty() && visited.len() < MAX_CONFIGS {
        let mut batch = Vec::new();
        while batch.len() < FETCH_CONCURRENCY && visited.len() < MAX_CONFIGS {
            let Some(next) = queue.pop_front() else {
                break;
            };
            if visited.insert(next.clone()) {
                batch.push(next);
            }
        }
        if batch.is_empty() {
            break;
        }
        let results = join_all(batch.into_iter().map(|url| {
            let fetcher = fetcher.clone();
            async move {
                let result = fetch_and_parse(fetcher, url.clone()).await;
                (url, result)
            }
        }))
        .await;
        for (url, result) in results {
            match result {
                Ok(extracted) => {
                    stores += 1;
                    total += extracted.total;
                    skipped += extracted.skipped;
                    raw_sites.extend(extracted.sites);
                    raw_lives.extend(extracted.lives);
                    for next in extracted.stores {
                        if !visited.contains(&next) && visited.len() + queue.len() < MAX_CONFIGS {
                            queue.push_back(next);
                        }
                    }
                }
                Err(reason) => {
                    if url == start {
                        return Err(reason);
                    }
                    store_failures.push(TvBoxStoreFailure { url, reason });
                }
            }
        }
    }

    let mut seen = HashSet::new();
    let mut sites = Vec::new();
    for site in raw_sites {
        if seen.insert(canonical_api(&site.api)) {
            sites.push(site);
        }
    }
    let mut seen_lives = HashSet::new();
    let mut lives = Vec::new();
    for live in raw_lives {
        if seen_lives.insert(canonical_live_url(&live.url)) {
            lives.push(live);
        }
    }
    Ok(TvBoxFetchResult {
        sites,
        has_live: !lives.is_empty(),
        lives,
        stores,
        skipped,
        total,
        store_failures,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn probe_queries_and_item_detection() {
        assert_eq!(
            list_query(
                "https://a.example/api.php/provide/vod/",
                "videolist",
                "type:30"
            ),
            "https://a.example/api.php/provide/vod/?ac=videolist&t=30&pg=1"
        );
        assert_eq!(
            list_query("https://a.example/api.php/provide/vod/", "detail", "latest"),
            "https://a.example/api.php/provide/vod/?ac=detail&pg=1"
        );
        assert!(has_items(r#"{"code":1,"list":[{"vod_id":1}]}"#).unwrap());
        assert!(!has_items(r#"{"code":1,"list":[]}"#).unwrap());
        assert!(has_items(r#"<rss><list><video id="1"/></list></rss>"#).unwrap());
        assert!(has_items(r#"{"code":0,"msg":"bad"}"#).is_err());
        assert_eq!(
            normalize_api(" https://a.example/api.php/provide/vod/at/xml/?ac=list ").unwrap(),
            "https://a.example/api.php/provide/vod/"
        );
    }

    #[test]
    fn extracts_base64_config_appended_to_an_image() {
        let json =
            r#"{"sites":[{"name":"甲","type":1,"api":"https://a.example/api.php/provide/vod/"}]}"#;
        let encoded = base64::engine::general_purpose::STANDARD.encode(json);
        let mut image = vec![0xff, 0xd8, 0xff, 0xd9, b'x', b'y'];
        image.extend_from_slice(b"**");
        image.extend_from_slice(encoded.as_bytes());
        let text = extract_image_config(&image).expect("image config");
        assert_eq!(text, json);
        assert!(extract_image_config(b"{\"sites\":[]}").is_none());
    }

    #[test]
    fn parses_jsonc_and_keeps_only_type_0_1_http_sites() {
        let raw = parse_jsonc(
            r#"// comment
            {
              "urls": [{"url": "https://example.com/store.json"}],
              "sites": [
                {"name": "甲", "type": 0, "api": "https://a.example/api.php/provide/vod/?ac=list"},
                {"name": "乙", "type": "1", "api": " http://b.example/api.php/provide/vod "},
                {"name": "爬虫", "type": 3, "api": "csp_Demo"},
                {"name": "本地", "type": 1, "api": "./libs/a.js"},
              ],
            }"#,
        )
        .unwrap();
        let extracted = extract_config(&raw, None);
        assert_eq!(extracted.stores, ["https://example.com/store.json"]);
        assert_eq!(extracted.sites.len(), 2);
        assert_eq!(extracted.sites[0].kind, 0);
        assert_eq!(
            extracted.sites[1].api,
            "http://b.example/api.php/provide/vod"
        );
        assert_eq!((extracted.total, extracted.skipped), (4, 2));
    }

    #[test]
    fn extracts_lives_metadata_without_fetching_playlists() {
        let raw = parse_jsonc(
            r#"{
              "lives": [
                {"name": "甲", "type": 0, "url": "./libs/tv/a.txt", "ua": " okhttp ", "epg": "https://epg/?c={name}", "logo": "https://logo/{name}.png", "playerType": 1},
                {"name": "乙", "type": "0", "url": "https://b.example/tv.m3u"},
                {"name": "坏", "type": 0, "url": "mitv://unsupported"},
                {"name": "缺地址", "type": 0},
              ],
            }"#,
        )
        .unwrap();
        let base = Url::parse("https://a.example/box/m.json").unwrap();
        let extracted = extract_config(&raw, Some(&base));
        assert_eq!(extracted.lives.len(), 2);
        assert_eq!(extracted.lives[0].name, "甲");
        assert_eq!(
            extracted.lives[0].url,
            "https://a.example/box/libs/tv/a.txt"
        );
        assert_eq!(extracted.lives[0].kind, 0);
        assert_eq!(extracted.lives[0].ua.as_deref(), Some("okhttp"));
        assert_eq!(extracted.lives[0].player_type.as_deref(), Some("1"));
        assert_eq!(extracted.lives[1].url, "https://b.example/tv.m3u");
        assert_eq!(
            canonical_live_url("https://b.example/tv.m3u#frag"),
            "https://b.example/tv.m3u"
        );
    }

    #[test]
    fn canonical_api_normalizes_query_format_and_host() {
        assert_eq!(
            canonical_api("https://EXAMPLE.com/api.php/provide/vod/?ac=list"),
            "https://example.com/api.php/provide/vod/"
        );
        assert_eq!(
            canonical_api("https://example.com/api.php/provide/vod/at/xml/"),
            "https://example.com/api.php/provide/vod/"
        );
        assert_eq!(
            canonical_api("https://example.com/api.php/provide/vod/from/hym3u8"),
            "https://example.com/api.php/provide/vod/from/hym3u8/"
        );
    }
}
