//! This crate's texts in the language the app shows (see ntv-i18n): [`TEXTS`], built from every `locales/*.json` by `ntv-i18n`.
//! `plugins` gives the capability names the app's TS side uses too.

pub(crate) use ntv_i18n::TEXTS;

/// `tr!("area.key", name = value)`: the text of a key of [`TEXTS`] in the language the app shows.
macro_rules! tr {
    ($($arg:tt)*) => {
        ::ntv_i18n::tr!($crate::i18n::TEXTS, $($arg)*)
    };
}
pub(crate) use tr;
