//! Localized texts for `ntv-torrent`: [`TEXTS`], built from every `locales/*.json` by `ntv-i18n`.

pub(crate) use ntv_i18n::TEXTS;

/// Looks up a localized string in `locales/torrent.json` for the active UI language.
macro_rules! tr {
    ($($arg:tt)*) => {
        ::ntv_i18n::tr!($crate::i18n::TEXTS, $($arg)*)
    };
}
pub(crate) use tr;
