// A poster card (2:3) reused by the dynamic home rows, content channel grids and catalog lists.
// Its size follows the active form factor: 156×216 on TV, 126×162 on desktop, 140×190 on tablet, 112×155 on phone.
import { Text, View } from "nsh";
import { AppImage } from "./AppImage";
import type { Media } from "ntv-native";
import { formFactor } from "./ui";
import { Icon } from "./ui";

export interface PosterSize {
  w: number;
  h: number;
  title: number;
  sub: number;
}

export function posterSize(): PosterSize {
  switch (formFactor()) {
    case "tv":
      return { w: 156, h: 216, title: 18, sub: 13 };
    case "desktop":
      return { w: 126, h: 162, title: 15, sub: 11.5 };
    case "tablet":
      return { w: 140, h: 190, title: 15, sub: 11.5 };
    default:
      return { w: 112, h: 155, title: 13, sub: 10.5 };
  }
}

/** The one-line metadata under a title: "2024 · 8.1". */
export function mediaMeta(media: Media): string {
  const parts: string[] = [];
  if (media.year) parts.push(media.year);
  if (typeof media.rating === "number" && Number.isFinite(media.rating)) parts.push(media.rating.toFixed(1));
  if (parts.length === 0 && media.subtitle) return media.subtitle;
  return parts.join(" · ");
}

export function MediaPoster(props: { media: Media; rank?: number }) {
  const size = () => posterSize();
  const badge = () => props.media.badges?.[0] ?? null;
  return (
    <View class="shrink-0" style={{ width: size().w }}>
      <View
        class="relative overflow-hidden items-center justify-center rounded-(--radius) bg-secondary"
        style={{ width: size().w, height: size().h }}
      >
        <If when={props.media.poster ?? null} else={<Icon name="film" size="lg" tone="muted" />}>
          {(src) => (
            <AppImage
              src={src()}
              style={{ objectFit: "cover" }}
              class="w-full h-full"
              accessibilityLabel={props.media.title}
            />
          )}
        </If>
        <If when={props.rank ?? null}>
          {(rank) => (
            <View class="absolute top-1 left-1 rounded-md bg-scrim/80 px-1.5 py-0.5">
              <Text class="text-[12px] font-bold text-foreground">{rank()}</Text>
            </View>
          )}
        </If>
        <If when={badge()}>
          {(label) => (
            <View class="absolute top-1 right-1 rounded-md bg-primary/85 px-1.5 py-0.5">
              <Text class="text-[10px] font-bold text-primary-foreground">{label()}</Text>
            </View>
          )}
        </If>
      </View>
      <Text class="mt-1.5 font-semibold text-foreground line-clamp-2" style={{ fontSize: size().title }}>
        {props.media.title}
      </Text>
      <If when={mediaMeta(props.media)}>
        {(meta) => (
          <Text class="text-muted-foreground line-clamp-1" style={{ fontSize: size().sub }}>
            {meta()}
          </Text>
        )}
      </If>
    </View>
  );
}
