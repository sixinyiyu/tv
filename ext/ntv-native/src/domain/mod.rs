//! The domain model: plugin manifests and the data of each extension point (media library and sections, playback sources, web resolvers, themes).

mod catalog_page;
mod config;
mod live;
mod live_parser;
mod login;
mod media;
pub(crate) mod music;
pub mod naming;
mod plugin;
mod resolve;
mod section;
mod source;
mod subtitle;
mod theme;

pub use catalog_page::{CatalogPage, Channel, PageAction, PageBenefit, PageChip, PageSort};
pub use config::{ConfigField, ConfigOption, FieldKind};
pub use live::{LiveChannel, LivePlaylist, LiveStream};
pub use live_parser::parse_live_playlist;
pub use login::{ConfigLevel, LoginKind, LoginPoll, LoginSpec, LoginStatus, QrLogin, QrMatrix};
pub use media::{Media, MediaDetail, MediaKind, MediaPage, Person, Season};
pub use music::{MusicItem, MusicLyric, MusicPage, MusicTopListGroup};
pub(crate) use plugin::is_windows_reserved_name;
pub use plugin::{Capability, ManifestError, PluginManifest};
pub use resolve::Resolved;
pub use section::{
    BuiltinSection, Fact, Page, Section, SectionLayout, Tile, default_detail_sections,
    normalize_sections,
};
pub(crate) use source::RawBrowse;
pub use source::{
    BrowsePage, Episode, MAX_CONNECTIONS, PlayLine, SourceDetail, SourceFolder, SourceItem,
    SourceKind, SourcePage,
};
pub use theme::{Appearance, GlassEffect, GlassSpec, ShapeSpec, ThemeSpec};
