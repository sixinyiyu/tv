//! Tests for the built-in live_m3u plugin: M3U/M3U8 and IPTV txt parsing against a fake fetcher.

use std::rc::Rc;

use super::channels;
use crate::{
    application::runtime::PluginError,
    infrastructure::{
        http::{HttpError, Reply, Request},
        script::{FetchFuture, Fetcher, Services, block_on},
    },
    test_support::builtin,
};

const URL: &str = "https://a.com/tv.m3u";

struct Body(String);

impl Fetcher for Body {
    fn send(&self, _request: Request) -> FetchFuture {
        let reply = Ok(Reply {
            status: 200,
            headers: Vec::new(),
            body: self.0.clone().into_bytes(),
        });
        Box::pin(async move { reply })
    }
}

fn fetch(text: &str) -> Result<crate::domain::LivePlaylist, PluginError> {
    let fetcher: Rc<dyn Fetcher> = Rc::new(Body(text.to_owned()));
    let services = Services::with_fetcher(fetcher);
    block_on(channels(&builtin("live_m3u", &[("url", URL)]), services))
}

#[test]
fn parses_m3u_with_merged_lines_and_extvlcopt_headers() {
    let playlist = fetch(
        "#EXTM3U\n\
         #PLAYLIST:示例直播\n\
         #EXTINF:-1 tvg-logo=\"https://a.com/1.png\" group-title=\"央视\",CCTV-1\n\
         #EXTVLCOPT:http-user-agent=UA/1.0\n\
         #EXTVLCOPT:http-referrer=https://a.com/\n\
         http://a.com/1.m3u8\n\
         #EXTINF:-1 group-title=\"央视\",CCTV-1\n\
         http://a.com/2.m3u8\n\
         #EXTINF:-1 group-title=\"卫视\",湖南卫视\n\
         rtmp://a.com/live\n",
    )
    .unwrap();
    assert_eq!(playlist.title.as_deref(), Some("示例直播"));
    assert_eq!(playlist.channels.len(), 2);
    let cctv = &playlist.channels[0];
    assert_eq!(cctv.name, "CCTV-1");
    assert_eq!(cctv.group.as_deref(), Some("央视"));
    assert_eq!(cctv.logo.as_deref(), Some("https://a.com/1.png"));
    assert_eq!(cctv.streams.len(), 2);
    assert_eq!(cctv.streams[0].name.as_deref(), Some("线路1"));
    assert_eq!(
        cctv.streams[0]
            .headers
            .get("User-Agent")
            .map(String::as_str),
        Some("UA/1.0")
    );
    assert_eq!(
        cctv.streams[0].headers.get("Referer").map(String::as_str),
        Some("https://a.com/")
    );
    assert_eq!(cctv.streams[1].url, "http://a.com/2.m3u8");
    let hunan = &playlist.channels[1];
    assert_eq!(
        (hunan.name.as_str(), hunan.group.as_deref()),
        ("湖南卫视", Some("卫视"))
    );
    assert_eq!(hunan.streams[0].url, "rtmp://a.com/live");
}

#[test]
fn parses_iptv_txt_with_genre_groups() {
    let playlist = fetch(
        "央视,#genre#\n\
         CCTV-1,http://a.com/1.m3u8\n\
         CCTV-2,http://a.com/2.m3u8\n\
         卫视,#genre#\n\
         湖南卫视,http://a.com/3.m3u8\n",
    )
    .unwrap();
    assert_eq!(playlist.channels.len(), 3);
    assert_eq!(
        playlist
            .channels
            .iter()
            .map(|c| (c.name.as_str(), c.group.as_deref()))
            .collect::<Vec<_>>(),
        [
            ("CCTV-1", Some("央视")),
            ("CCTV-2", Some("央视")),
            ("湖南卫视", Some("卫视")),
        ]
    );
}

#[test]
fn empty_m3u_reports_no_channels() {
    let err = fetch("#EXTM3U\n#EXTINF:-1 group-title=\"空\",\n").unwrap_err();
    assert!(matches!(err, PluginError::Script(_)), "{err}");
}

#[test]
fn invalid_address_is_rejected_by_plugin() {
    let fetcher: Rc<dyn Fetcher> = Rc::new(Body(String::new()));
    let services = Services::with_fetcher(fetcher);
    let err = block_on(channels(
        &builtin("live_m3u", &[("url", "not a url")]),
        services,
    ))
    .unwrap_err();
    assert!(matches!(err, PluginError::Script(_)), "{err}");
}

#[test]
fn http_error_is_reported() {
    struct Failing;
    impl Fetcher for Failing {
        fn send(&self, _request: Request) -> FetchFuture {
            Box::pin(async { Err::<Reply, _>(HttpError::Timeout) })
        }
    }
    let services = Services::with_fetcher(Rc::new(Failing));
    let err = block_on(channels(&builtin("live_m3u", &[("url", URL)]), services)).unwrap_err();
    assert!(matches!(err, PluginError::Script(_)), "{err}");
}
