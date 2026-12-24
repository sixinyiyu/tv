//! JNI entrypoints for Java helper classes (`AdFilter` and `CastProxy`).

use nsh::jni::{
    JNIEnv,
    objects::{JByteArray, JClass, JString},
    sys::{jboolean, jbyteArray},
};

use crate::jvm;

/// `AdFilter.nativeStrip`: removes the ad segments from raw UTF-8 playlist bytes; returns null when nothing is removed.
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_ntv_player_AdFilter_nativeStrip<'local>(
    mut env: JNIEnv<'local>,
    _: JClass<'local>,
    uri: JString<'local>,
    input: JByteArray<'local>,
) -> jbyteArray {
    let Some(uri) = jvm::read_string(&mut env, &uri) else {
        return std::ptr::null_mut();
    };
    let Ok(raw) = env.convert_byte_array(&input) else {
        return std::ptr::null_mut();
    };
    let text = String::from_utf8_lossy(&raw);
    let Some(stripped) = crate::ads::strip(&uri, &text) else {
        return std::ptr::null_mut();
    };
    log::info!(
        "ntv.player: stripped {} ad breaks ({} segments, {:.1} s): {uri}",
        stripped.groups,
        stripped.segments,
        stripped.seconds
    );
    env.byte_array_from_slice(stripped.playlist.as_bytes())
        .map(JByteArray::into_raw)
        .unwrap_or(std::ptr::null_mut())
}

/// `CastProxy.nativeRewrite`: rewrites raw UTF-8 HLS playlist bytes for the TV (`crate::cast::rewrite`).
/// Returns a packed `byte[]`: `[u32 BE playlist_len][playlist UTF-8][route + ' ' + target1 UTF-8]\0[...]`.
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_ntv_player_CastProxy_nativeRewrite<'local>(
    mut env: JNIEnv<'local>,
    _: JClass<'local>,
    url: JString<'local>,
    input: JByteArray<'local>,
    base: JString<'local>,
    relay: jboolean,
) -> jbyteArray {
    let (Some(url), Some(base)) = (
        jvm::read_string(&mut env, &url),
        jvm::read_string(&mut env, &base),
    ) else {
        return std::ptr::null_mut();
    };
    let Ok(raw) = env.convert_byte_array(&input) else {
        return std::ptr::null_mut();
    };
    let text = String::from_utf8_lossy(&raw);
    let out = crate::cast::rewrite::rewrite(&url, &text, &base, relay != 0);

    let targets_bytes: usize = out.targets.iter().map(|(_, t)| t.len() + 3).sum();
    let Ok(playlist_len) = u32::try_from(out.playlist.len()) else {
        return std::ptr::null_mut();
    };
    let mut packed = Vec::with_capacity(4 + out.playlist.len() + targets_bytes);
    packed.extend_from_slice(&playlist_len.to_be_bytes());
    packed.extend_from_slice(out.playlist.as_bytes());
    for (route, target) in &out.targets {
        packed.extend_from_slice(route.path().as_bytes());
        packed.push(b' ');
        packed.extend_from_slice(target.as_bytes());
        packed.push(0);
    }
    env.byte_array_from_slice(&packed)
        .map(JByteArray::into_raw)
        .unwrap_or(std::ptr::null_mut())
}

/// `CastProxy.nativePrepareSubtitle`: decompresses, normalizes to UTF-8, and converts any supported text
/// external subtitle format (SRT/ASS/SSA/VTT/LRC/SMI/TTML) into clean UTF-8 `.srt` bytes; returns null on failure or bitmap input.
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_ntv_player_CastProxy_nativePrepareSubtitle<'local>(
    mut env: JNIEnv<'local>,
    _: JClass<'local>,
    format: JString<'local>,
    url: JString<'local>,
    content_type: JString<'local>,
    input: JByteArray<'local>,
) -> jbyteArray {
    let format_name = jvm::read_string(&mut env, &format).unwrap_or_default();
    let url = jvm::read_string(&mut env, &url).unwrap_or_default();
    let content_type = jvm::read_string(&mut env, &content_type);
    let Ok(raw) = env.convert_byte_array(&input) else {
        return std::ptr::null_mut();
    };
    let requested = crate::cast::subtitle::parse_format_name(&format_name);
    match crate::cast::subtitle::to_srt(requested, &url, content_type.as_deref(), &raw) {
        Ok(srt) => env
            .byte_array_from_slice(&srt)
            .map(JByteArray::into_raw)
            .unwrap_or(std::ptr::null_mut()),
        Err(err) => {
            log::warn!("ntv.cast: subtitle conversion failed for {url}: {err}");
            std::ptr::null_mut()
        }
    }
}
