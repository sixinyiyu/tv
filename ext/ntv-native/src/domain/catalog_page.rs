//! Declarative catalog pages: top-navigation channels and channel/topic/campaign pages a catalog plugin
//! offers. The host renders them with its own templates (`SectionView`, campaign header, chips, ...).

use nsh_core::prelude::*;
use serde::{Deserialize, Serialize};

use super::section::Section;

/// A top-navigation channel declared by a catalog plugin.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Channel {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub order: Option<i32>,
    /// Simple channel: opens `catalog.list(list, page)`.
    #[serde(default)]
    pub list: Option<String>,
    /// Complex channel: opens `catalog.page(page, options)`.
    #[serde(default)]
    pub page: Option<String>,
}

/// A filter chip of a topic/channel page; each chip names the `catalog.list` to show.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PageChip {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub list: Option<String>,
    #[serde(default)]
    pub default: Option<bool>,
}

/// A sort option of a topic page.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PageSort {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub default: Option<bool>,
}

/// A campaign action button: an external URL or another catalog page.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PageAction {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub primary: Option<bool>,
    #[serde(default)]
    pub url: Option<String>,
    #[serde(default)]
    pub page: Option<String>,
}

/// One benefit card of a campaign page.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PageBenefit {
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub description: Option<String>,
}

/// A declarative page returned by `catalog.page(id, options)`.
#[derive(Debug, Clone, Default, PartialEq, JsObject, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogPage {
    pub id: String,
    /// `"channel" | "topic" | "campaign"`.
    pub template: String,
    pub title: String,
    pub subtitle: Option<String>,
    pub description: Option<String>,
    pub backdrop: Option<String>,
    pub poster: Option<String>,
    pub chips: Vec<PageChip>,
    pub sorts: Vec<PageSort>,
    pub countdown_end: Option<i64>,
    pub actions: Vec<PageAction>,
    pub benefits: Vec<PageBenefit>,
    pub sections: Vec<Section>,
    pub text: Option<String>,
}
