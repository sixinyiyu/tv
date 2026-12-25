//! Media library use cases (`catalog` extension point): home sections, lists, details, search,
//! and optional related recommendations.

use serde_json::{Value, json};

use super::runtime::{self, PluginError, PluginRef, array, decode};
use crate::i18n::tr;
use std::collections::HashSet;

use serde::Deserialize;

use crate::{
    domain::{
        Capability, CatalogPage, Channel, Media, MediaDetail, MediaPage, Page, PageAction,
        PageBenefit, PageChip, PageSort, Section, default_detail_sections, normalize_sections,
    },
    infrastructure::script::{ScriptError, Services},
};

const MAX_RELATED: usize = 30;

pub async fn home(plugin: &PluginRef, services: Services) -> Result<Vec<Section>, PluginError> {
    let value = runtime::call(plugin, Capability::Catalog, "home", &[], services).await?;
    Ok(normalize_sections(array(value, "home")?, Page::Home))
}

pub async fn list(
    plugin: &PluginRef,
    services: Services,
    list_id: &str,
    page: u32,
) -> Result<MediaPage, PluginError> {
    let (items, has_more) = runtime::paged(
        plugin,
        Capability::Catalog,
        "list",
        &[json!(list_id), json!(page.max(1))],
        services,
        Media::normalize,
    )
    .await?;
    Ok(MediaPage { items, has_more })
}

pub async fn search(
    plugin: &PluginRef,
    services: Services,
    keyword: &str,
    page: u32,
) -> Result<MediaPage, PluginError> {
    let keyword = keyword.trim();
    if keyword.is_empty() {
        return Ok(MediaPage::default());
    }
    let (items, has_more) = runtime::paged(
        plugin,
        Capability::Catalog,
        "search",
        &[json!(keyword), json!(page.max(1))],
        services,
        Media::normalize,
    )
    .await?;
    Ok(MediaPage { items, has_more })
}

pub async fn detail(
    plugin: &PluginRef,
    services: Services,
    id: &str,
) -> Result<Option<MediaDetail>, PluginError> {
    match runtime::call(
        plugin,
        Capability::Catalog,
        "detail",
        &[json!(id)],
        services,
    )
    .await?
    {
        Value::Null => Ok(None),
        mut value => {
            let sections = match value.as_object_mut().and_then(|o| o.remove("sections")) {
                Some(Value::Array(items)) => normalize_sections(items, Page::Detail),
                _ => default_detail_sections(),
            };
            let mut detail = decode::<MediaDetail>(value, "detail")?
                .normalize()
                .ok_or_else(|| PluginError::Invalid(tr!("plugin_error.catalog_detail")))?;
            detail.sections = sections;
            Ok(Some(detail))
        }
    }
}

pub async fn related(
    plugin: &PluginRef,
    services: Services,
    id: &str,
) -> Result<Vec<Media>, PluginError> {
    let value = match runtime::call(
        plugin,
        Capability::Catalog,
        "related",
        &[json!(id)],
        services,
    )
    .await
    {
        Err(PluginError::Script(ScriptError::MissingExport(_))) => return Ok(Vec::new()),
        other => other?,
    };
    Ok(array(value, "related")?
        .into_iter()
        .filter_map(|v| serde_json::from_value::<Media>(v).ok()?.normalize())
        .filter(|m| m.id != id)
        .take(MAX_RELATED)
        .collect())
}

#[cfg(test)]
mod tests;
#[cfg(test)]
mod tmdb_tests;

fn clean_opt(value: Option<String>) -> Option<String> {
    value.map(|v| v.trim().to_owned()).filter(|v| !v.is_empty())
}

/// Channels a catalog plugin declares for the top navigation (empty when it exports no `channels`).
pub async fn channels(plugin: &PluginRef, services: Services) -> Result<Vec<Channel>, PluginError> {
    let value = match runtime::call(plugin, Capability::Catalog, "channels", &[], services).await {
        Ok(value) => value,
        Err(PluginError::Script(ScriptError::MissingExport(_))) => return Ok(Vec::new()),
        Err(error) => return Err(error),
    };
    let mut seen = HashSet::new();
    let mut list: Vec<Channel> = array(value, "channels")?
        .into_iter()
        .filter_map(|item| serde_json::from_value::<Channel>(item).ok())
        .filter_map(|channel| {
            let id = channel.id.trim().to_owned();
            let title = channel.title.trim().to_owned();
            if id.is_empty() || title.is_empty() || !seen.insert(id.clone()) {
                return None;
            }
            Some(Channel {
                id,
                title,
                icon: clean_opt(channel.icon),
                order: channel.order,
                list: clean_opt(channel.list),
                page: clean_opt(channel.page),
            })
        })
        .collect();
    list.sort_by_key(|channel| channel.order.unwrap_or(i32::MAX));
    Ok(list)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawCatalogPage {
    #[serde(default)]
    id: Option<String>,
    #[serde(default)]
    template: Option<String>,
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    subtitle: Option<String>,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    backdrop: Option<String>,
    #[serde(default)]
    poster: Option<String>,
    #[serde(default)]
    chips: Vec<PageChip>,
    #[serde(default)]
    sorts: Vec<PageSort>,
    #[serde(default)]
    countdown_end: Option<i64>,
    #[serde(default)]
    actions: Vec<PageAction>,
    #[serde(default)]
    benefits: Vec<PageBenefit>,
    #[serde(default)]
    text: Option<String>,
    #[serde(default)]
    sections: Option<Vec<Value>>,
}

/// A declarative catalog page (channel/topic/campaign), or null when the plugin has no such page.
pub async fn page(
    plugin: &PluginRef,
    services: Services,
    id: &str,
    options: &str,
) -> Result<Option<CatalogPage>, PluginError> {
    let options_value = if options.trim().is_empty() {
        json!({})
    } else {
        serde_json::from_str::<Value>(options).unwrap_or_else(|_| json!({}))
    };
    let value = match runtime::call(
        plugin,
        Capability::Catalog,
        "page",
        &[json!(id), options_value],
        services,
    )
    .await
    {
        Ok(Value::Null) => return Ok(None),
        Ok(value) => value,
        Err(PluginError::Script(ScriptError::MissingExport(_))) => return Ok(None),
        Err(error) => return Err(error),
    };
    if value.is_null() {
        return Ok(None);
    }
    let raw = decode::<RawCatalogPage>(value, "page")?;
    let template = raw
        .template
        .map(|t| t.trim().to_ascii_lowercase())
        .filter(|t| matches!(t.as_str(), "channel" | "topic" | "campaign"))
        .unwrap_or_else(|| "topic".to_owned());
    let page_id = clean_opt(raw.id).unwrap_or_else(|| id.trim().to_owned());
    let title = raw.title.map(|t| t.trim().to_owned()).unwrap_or_default();
    let sections = raw
        .sections
        .map(|items| normalize_sections(items, Page::Home))
        .unwrap_or_default();
    Ok(Some(CatalogPage {
        id: page_id,
        template,
        title,
        subtitle: clean_opt(raw.subtitle),
        description: clean_opt(raw.description),
        backdrop: clean_opt(raw.backdrop),
        poster: clean_opt(raw.poster),
        chips: raw.chips,
        sorts: raw.sorts,
        countdown_end: raw.countdown_end,
        actions: raw.actions,
        benefits: raw.benefits,
        sections,
        text: clean_opt(raw.text),
    }))
}
