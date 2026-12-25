// Remote images from hotlink-protected CDNs (Douban's img*.doubanio.com) need a Referer.
// nsh's native <Image> loader does not send one, so for those hosts fetch the bytes with the
// required header and hand them to <Image> as a blob: URL; ordinary URLs render directly.
import { effect, Image, resource, View } from "nsh";
import type { ImageProps } from "nsh";

const REFERER_HOSTS: { suffix: string; referer: string }[] = [
  { suffix: "doubanio.com", referer: "https://m.douban.com/" },
];

function refererFor(src: string): string | null {
  try {
    const host = new URL(src).hostname.toLowerCase();
    const rule = REFERER_HOSTS.find((item) => host === item.suffix || host.endsWith(`.${item.suffix}`));
    return rule ? rule.referer : null;
  } catch {
    return null;
  }
}

export interface AppImageProps {
  src: string;
  class?: string;
  style?: ImageProps["style"];
  accessibilityLabel?: string;
  fadeDuration?: number;
}

export function AppImage(props: AppImageProps) {
  const referer = () => refererFor(props.src);
  const remote = resource(
    () => (referer() ? props.src : null),
    async (src, info) => {
      if (!src) return null;
      const response = await fetch(src, {
        headers: { Referer: refererFor(src) ?? "" },
        signal: info.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      return { src, url: URL.createObjectURL(blob) };
    },
  );
  // Recycled rows can change `src` while the old resource value is still kept: only show the
  // blob URL belonging to the current src.
  const remoteUrl = () => {
    const loaded = remote();
    return loaded && loaded.src === props.src ? loaded.url : null;
  };

  effect(() => {
    const loaded = remote();
    return () => {
      if (loaded) URL.revokeObjectURL(loaded.url);
    };
  });

  const image = (src: string) => (
    <Image
      src={src}
      style={props.style}
      class={props.class}
      accessibilityLabel={props.accessibilityLabel}
      fadeDuration={props.fadeDuration}
    />
  );

  return (
    <If when={referer() !== null} else={image(props.src)}>
      <If when={remoteUrl()} else={<View class={props.class} style={props.style} />}>
        {(url) => image(url())}
      </If>
    </If>
  );
}
