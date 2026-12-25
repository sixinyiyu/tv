//! Native TVBox single-store / multi-store config importer.
//!
//! Fetches config URLs concurrently through the app's HTTP stack (following redirects, with the
//! host's request timeout), parses JSONC, expands top-level `urls` stores, keeps only MacCMS
//! `type: 0/1` sites with an HTTP(S) API, and de-duplicates them by normalized API URL.

use std::{
    collections::{HashSet, VecDeque},
    rc::Rc,
};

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

#[derive(Debug, Clone, PartialEq, Eq, JsObject, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TvBoxStoreFailure {
    pub url: String,
    pub reason: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, JsObject, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TvBoxFetchResult {
    pub sites: Vec<TvBoxSite>,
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
    /// Downloads a TVBox single/multi-store config and returns only normalized `type: 0/1` sites.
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

async fn fetch_text(fetcher: Rc<dyn Fetcher>, start: &str) -> Result<String, String> {
    let mut current = start.trim().to_owned();
    for _ in 0..=MAX_REDIRECTS {
        let reply = fetcher
            .send(Request::get(current.clone(), Vec::new()))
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
        let text = String::from_utf8_lossy(&reply.body).into_owned();
        if text.trim().is_empty() {
            return Err("empty_config".to_owned());
        }
        return Ok(text);
    }
    Err("too_many_redirects".to_owned())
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

fn extract_config(raw: &Value) -> Extracted {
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
    let Some(sites) = raw.get("sites").and_then(Value::as_array) else {
        return out;
    };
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
    let text = fetch_text(fetcher, &url).await?;
    let raw = parse_jsonc(&text)?;
    Ok(extract_config(&raw))
}

async fn fetch_sites_inner(
    start: String,
    fetcher: Rc<dyn Fetcher>,
) -> Result<TvBoxFetchResult, String> {
    let mut queue = VecDeque::from([start.clone()]);
    let mut visited: HashSet<String> = HashSet::new();
    let mut raw_sites: Vec<TvBoxSite> = Vec::new();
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
    Ok(TvBoxFetchResult {
        sites,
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
        let extracted = extract_config(&raw);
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
