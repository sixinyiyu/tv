// Renders one normalized catalog `Section` with the layout its plugin chose. Sizes follow the active form
// factor (TV 10-foot, desktop, tablet, phone); cards are Pressable so the TV remote can focus them.
import { Scroll, signal, Text, View } from "nsh";
import type { Fact, LiveChannel, Media, Person, Section, Tile } from "ntv-native";
import { t } from "../core/i18n";
import { sectionShowsSeeAll } from "../core/plugins/section-content";
import { AppImage } from "./AppImage";
import { MediaPoster, mediaMeta } from "./MediaPoster";
import {
  Card,
  formFactor,
  GAP,
  gutterX,
  Icon,
  ICON_NAMES,
  type IconName,
  Pressable,
} from "./ui";

export interface SectionViewProps {
  section: Section;
  /** Opens another catalog list (`section.list` / `tile.list`); without it the cards are not pressable. */
  onOpenList?: (listId: string, title: string) => void;
  /** Opens a media detail page; preferred over opening the section's list when set. */
  onOpenMedia?: (media: Media) => void;
  /** Plays media that carries direct playback lines (`Media.play`). */
  onPlayMedia?: (media: Media) => void;
  /** Plays a live channel from a `live` section. */
  onPlayLive?: (channel: LiveChannel) => void;
  /** Opens a declarative catalog page (`Tile.page`, e.g. a topic or campaign page). */
  onOpenPage?: (pageId: string, title: string) => void;
}

const iconName = (name?: string | null): IconName | null =>
  name && (ICON_NAMES as string[]).includes(name) ? (name as IconName) : null;

function heroMeta(media: Media): string {
  const parts: string[] = [];
  if (media.year) parts.push(media.year);
  if (typeof media.rating === "number" && Number.isFinite(media.rating)) parts.push(media.rating.toFixed(1));
  if (media.subtitle) parts.push(media.subtitle);
  return parts.join(" · ");
}

function rowTitleSize(): number {
  switch (formFactor()) {
    case "tv":
      return 27;
    case "desktop":
    case "tablet":
      return 21;
    default:
      return 18;
  }
}

function heroHeight(): number {
  switch (formFactor()) {
    case "tv":
      return 348;
    case "desktop":
      return 256;
    case "tablet":
      return 244;
    default:
      return 196;
  }
}

function heroTitleSize(): number {
  switch (formFactor()) {
    case "tv":
      return 46;
    case "desktop":
      return 36;
    case "tablet":
      return 34;
    default:
      return 26;
  }
}

function backdropSize(): { w: number; h: number } {
  switch (formFactor()) {
    case "tv":
      return { w: 296, h: 166 };
    case "desktop":
      return { w: 260, h: 146 };
    case "tablet":
      return { w: 280, h: 158 };
    default:
      return { w: 196, h: 110 };
  }
}

function imageSize(): { w: number; h: number } {
  switch (formFactor()) {
    case "tv":
      return { w: 240, h: 135 };
    case "desktop":
      return { w: 200, h: 112 };
    case "tablet":
      return { w: 220, h: 124 };
    default:
      return { w: 160, h: 90 };
  }
}

function HeroBanner(props: {
  section: Section;
  onOpenList?: (listId: string, title: string) => void;
  onOpenMedia?: (media: Media) => void;
  onPlayMedia?: (media: Media) => void;
}) {
  const slide = signal(0);
  const total = () => props.section.media.length;
  const active = () => Math.min(Math.max(0, slide()), Math.max(0, total() - 1));
  const media = () => props.section.media[active()] ?? null;
  const copy = () => props.section.title;
  const openable = () =>
    media() !== null &&
    (!!props.onOpenMedia || (!!props.onPlayMedia && (media()?.play?.length ?? 0) > 0) || (!!props.section.list && !!props.onOpenList));
  const open = () => {
    const first = media();
    if (first && (first.play?.length ?? 0) > 0 && props.onPlayMedia) props.onPlayMedia(first);
    else if (first && props.onOpenMedia) props.onOpenMedia(first);
    else if (props.section.list) props.onOpenList?.(props.section.list, props.section.title);
  };

  return (
    <View class="relative w-full overflow-hidden rounded-(--radius) bg-secondary" style={{ height: heroHeight() }}>
      <If
        when={media()?.backdrop ?? media()?.poster ?? null}
        else={
          <View class="absolute inset-0 items-center justify-center">
            <Icon name="film" size="xl" tone="muted" />
          </View>
        }
      >
        {(src) => (
          <AppImage
            src={src()}
            style={{ objectFit: "cover" }}
            class="absolute inset-0 w-full h-full"
            accessibilityLabel={media()?.title ?? ""}
          />
        )}
      </If>
      <View
        class="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(90deg, rgba(5,8,11,0.96) 0%, rgba(5,8,11,0.78) 36%, rgba(5,8,11,0.16) 72%, rgba(5,8,11,0.45) 100%)",
        }}
      />
      <View
        class="absolute inset-x-0 bottom-0"
        style={{ height: "45%", backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.55) 100%)" }}
      />
      <If when={media() !== null}>
        {() => (
          <View
            class={`absolute inset-y-0 left-0 flex-col justify-center gap-2 ${formFactor() === "phone" ? "px-4" : "px-10"}`}
            style={{ maxWidth: "72%" }}
          >
            <If when={copy().trim().length > 0}>
              <Text class="text-[14px] font-semibold text-primary">{copy()}</Text>
            </If>
            <Text class="font-bold text-foreground line-clamp-2" style={{ fontSize: heroTitleSize() }}>
              {media()?.title ?? ""}
            </Text>
            <If when={heroMeta(media()!)}>
              {(meta) => <Text class="text-[13px] text-muted-foreground">{meta()}</Text>}
            </If>
            <If when={media()?.overview ?? null}>
              {(overview) => (
                <Text class="text-[14px] text-muted-foreground line-clamp-2" style={{ maxWidth: 640 }}>
                  {overview()}
                </Text>
              )}
            </If>
            <If when={openable()}>
              <View class="flex-row items-center gap-2 pt-1">
                <Pressable onPress={open} accessibilityLabel={t("detail.view")} class="rounded-full bg-primary px-5 py-2">
                  <Text class="text-[14px] font-bold text-primary-foreground">{t("detail.view")}</Text>
                </Pressable>
              </View>
            </If>
            <If when={total() > 1}>
              <View class="flex-row items-center gap-1 pt-1">
                <Each of={props.section.media} key={(item, index) => `${index}:${item.id}`}>
                  {(item, index) => (
                    <Pressable
                      onPress={() => slide.set(index())}
                      accessibilityLabel={`${index() + 1} / ${total()}`}
                      class="rounded-full p-1"
                    >
                      <View
                        class="rounded-full"
                        classList={{ "bg-primary": index() === active(), "bg-foreground/30": index() !== active() }}
                        style={{ width: index() === active() ? 18 : 6, height: 6 }}
                      />
                    </Pressable>
                  )}
                </Each>
              </View>
            </If>
          </View>
        )}
      </If>
    </View>
  );
}

function PosterRow(props: { media: Media[]; onPress?: (media: Media) => void }) {
  return (
    <Scroll horizontal class="w-full" scrollbar={false}>
      <View class={`flex-row ${GAP.element} py-1`}>
        <Each of={props.media} key={(item) => item.id}>
          {(item) =>
            props.onPress ? (
              <Pressable onPress={() => props.onPress?.(item())} accessibilityLabel={item().title} class="rounded-(--radius)">
                <MediaPoster media={item()} />
              </Pressable>
            ) : (
              <MediaPoster media={item()} />
            )
          }
        </Each>
      </View>
    </Scroll>
  );
}

function BackdropCard(props: { media: Media; onPress?: () => void }) {
  const size = () => backdropSize();
  const body = (
    <View class="flex-col gap-1.5" style={{ width: size().w }}>
      <View
        class="overflow-hidden items-center justify-center rounded-(--radius) bg-secondary"
        style={{ width: size().w, height: size().h }}
      >
        <If
          when={props.media.backdrop ?? props.media.poster ?? null}
          else={<Icon name="film" size="lg" tone="muted" />}
        >
          {(src) => (
            <AppImage
              src={src()}
              style={{ objectFit: "cover" }}
              class="w-full h-full"
              accessibilityLabel={props.media.title}
            />
          )}
        </If>
      </View>
      <Text class="text-[14px] font-semibold text-foreground line-clamp-2">{props.media.title}</Text>
      <If when={mediaMeta(props.media)}>
        {(meta) => <Text class="text-[12px] text-muted-foreground">{meta()}</Text>}
      </If>
    </View>
  );
  return props.onPress ? (
    <Pressable onPress={props.onPress} accessibilityLabel={props.media.title} class="rounded-(--radius)">
      {body}
    </Pressable>
  ) : (
    body
  );
}

function BackdropRow(props: { media: Media[]; onPress?: (media: Media) => void }) {
  return (
    <Scroll horizontal class="w-full" scrollbar={false}>
      <View class={`flex-row ${GAP.element} py-1`}>
        <Each of={props.media} key={(item) => item.id}>
          {(item) => <BackdropCard media={item()} onPress={props.onPress ? () => props.onPress?.(item()) : undefined} />}
        </Each>
      </View>
    </Scroll>
  );
}

function TileChip(props: { tile: Tile; onPress?: () => void }) {
  const body = (
    <View class={`flex-row items-center gap-2 rounded-full bg-secondary px-4 py-2`}>
      <If when={iconName(props.tile.icon)}>{(name) => <Icon name={name()} size="sm" tone="muted" />}</If>
      <Text class="text-[14px] font-medium text-foreground">{props.tile.title}</Text>
    </View>
  );
  return props.onPress ? (
    <Pressable onPress={props.onPress} accessibilityLabel={props.tile.title} class="rounded-full">
      {body}
    </Pressable>
  ) : (
    body
  );
}

function PersonCard(props: { person: Person }) {
  const avatar = () => (formFactor() === "phone" ? 56 : 72);
  return (
    <View class="items-center gap-1" style={{ width: formFactor() === "phone" ? 76 : 96 }}>
      <View
        class="overflow-hidden items-center justify-center rounded-full bg-secondary"
        style={{ width: avatar(), height: avatar() }}
      >
        <If when={props.person.avatar ?? null} else={<Icon name="user" size="lg" tone="muted" />}>
          {(src) => (
            <AppImage
              src={src()}
              style={{ objectFit: "cover" }}
              class="w-full h-full"
              accessibilityLabel={props.person.name}
            />
          )}
        </If>
      </View>
      <Text class="text-[13px] font-medium text-foreground text-center line-clamp-2">{props.person.name}</Text>
      <If when={props.person.role ?? null}>
        {(role) => <Text class="text-[12px] text-muted-foreground text-center line-clamp-1">{role()}</Text>}
      </If>
    </View>
  );
}

function ImagesRow(props: { images: string[] }) {
  const size = () => imageSize();
  return (
    <Scroll horizontal class="w-full" scrollbar={false}>
      <View class={`flex-row ${GAP.element} py-1`}>
        <Each of={props.images} key="index">
          {(src) => (
            <View
              class="overflow-hidden items-center justify-center rounded-(--radius) bg-secondary"
              style={{ width: size().w, height: size().h }}
            >
              <AppImage src={src()} style={{ objectFit: "cover" }} class="w-full h-full" />
            </View>
          )}
        </Each>
      </View>
    </Scroll>
  );
}

function FactsList(props: { facts: Fact[] }) {
  return (
    <Card padded>
      <View class={GAP.compact}>
        <Each of={props.facts} key="index">
          {(fact) => (
            <View class="flex-row items-start gap-3">
              <Text class="w-[84px] shrink-0 text-[13px] text-muted-foreground">{fact().label}</Text>
              <Text class="flex-1 text-[13px] text-foreground">{fact().value}</Text>
            </View>
          )}
        </Each>
      </View>
    </Card>
  );
}


function chunkRows<T>(items: T[], cols: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return rows;
}

/** Fixed-column poster grid used by the `row-1`..`row-4` and `list` layouts. */
function MediaGrid(props: { media: Media[]; cols: number; ranked?: boolean; onPress?: (media: Media) => void }) {
  const rows = () => chunkRows(props.media, props.cols);
  return (
    <View class={`flex-col ${GAP.element}`}>
      <Each of={rows()} key="index">
        {(row, rowIndex) => (
          <View class={`flex-row items-start ${GAP.element}`}>
            <Each of={row()} key={(item) => item.id}>
              {(item, index) => {
                const offset = () => rowIndex() * props.cols + index();
                const body = (
                  <MediaPoster media={item()} rank={props.ranked ? offset() + 1 : undefined} />
                );
                return props.onPress ? (
                  <Pressable onPress={() => props.onPress?.(item())} accessibilityLabel={item().title} class="rounded-(--radius)">
                    {body}
                  </Pressable>
                ) : (
                  body
                );
              }}
            </Each>
          </View>
        )}
      </Each>
    </View>
  );
}

function LiveCard(props: { channel: LiveChannel; onPress?: () => void }) {
  const body = (
    <View class="flex-row items-center gap-3 rounded-(--radius) bg-secondary p-3">
      <View class="size-11 overflow-hidden items-center justify-center rounded-full bg-background">
        <If when={props.channel.logo ?? null} else={<Icon name="globe" size="md" tone="muted" />}>
          {(src) => (
            <AppImage src={src()} style={{ objectFit: "cover" }} class="w-full h-full" accessibilityLabel={props.channel.name} />
          )}
        </If>
      </View>
      <View class="min-w-0 flex-1 flex-col">
        <Text class="text-[14px] font-semibold text-foreground line-clamp-1">{props.channel.name}</Text>
        <If when={props.channel.group ?? null}>
          {(group) => <Text class="text-[12px] text-muted-foreground line-clamp-1">{group()}</Text>}
        </If>
      </View>
    </View>
  );
  return props.onPress ? (
    <Pressable onPress={props.onPress} accessibilityLabel={props.channel.name} class="rounded-(--radius)">
      {body}
    </Pressable>
  ) : (
    body
  );
}

function LiveGrid(props: { channels: LiveChannel[]; cols: number; onPress?: (channel: LiveChannel) => void }) {
  const rows = () => chunkRows(props.channels, props.cols);
  return (
    <View class={`flex-col ${GAP.element}`}>
      <Each of={rows()} key="index">
        {(row) => (
          <View class={`flex-row items-stretch ${GAP.element}`}>
            <Each of={row()} key={(channel) => `${channel.group ?? ""}:${channel.name}`}>
              {(channel) => (
                <View class="flex-1 min-w-0">
                  <LiveCard channel={channel()} onPress={props.onPress ? () => props.onPress?.(channel()) : undefined} />
                </View>
              )}
            </Each>
          </View>
        )}
      </Each>
    </View>
  );
}

function HeaderRow(props: { title: string; subtitle?: string | null; listId: string | null; onOpenList?: (listId: string, title: string) => void; showAll?: boolean }) {
  const openable = () => !!props.listId && !!props.onOpenList && props.showAll !== false;
  return (
    <View class="flex-row items-center justify-between">
      <View class="min-w-0 flex-1 flex-col">
        <Text class="font-bold text-foreground line-clamp-1" style={{ fontSize: rowTitleSize() }}>
          {props.title}
        </Text>
        <If when={props.subtitle ?? null}>
          {(subtitle) => <Text class="text-[12px] text-muted-foreground line-clamp-1">{subtitle()}</Text>}
        </If>
      </View>
      <If when={openable()}>
        <Pressable
          onPress={() => props.onOpenList?.(props.listId ?? "", props.title)}
          accessibilityLabel={t("common.see_all")}
        >
          <Text class="text-[13px] text-muted-foreground">{t("common.see_all")}</Text>
        </Pressable>
      </If>
    </View>
  );
}

export function SectionView(props: SectionViewProps) {
  const openSection = () => {
    if (props.section.list) props.onOpenList?.(props.section.list, props.section.title);
  };
  const openable = () => !!props.section.list && !!props.onOpenList;
  const openItem = (media: Media) => {
    if ((media.play?.length ?? 0) > 0 && props.onPlayMedia) props.onPlayMedia(media);
    else if (props.onOpenMedia) props.onOpenMedia(media);
    else openSection();
  };
  const rowPress = () =>
    props.onOpenMedia || props.onPlayMedia || openable() ? openItem : undefined;
  const gridCols = () => {
    switch (props.section.layout) {
      case "row2":
        return 2;
      case "row3":
        return 3;
      case "row4":
        return 4;
      default:
        return 1;
    }
  };
  const gridLayout = () =>
    props.section.layout === "row1" ||
    props.section.layout === "row2" ||
    props.section.layout === "row3" ||
    props.section.layout === "row4" ||
    props.section.layout === "list";
  const showsSeeAll = () => !!props.onOpenList && sectionShowsSeeAll(props.section);

  return (
    <View class={`flex-col ${GAP.element} ${gutterX()}`}>
      <If when={props.section.layout !== "hero" && props.section.title.trim().length > 0}>
        <HeaderRow
          title={props.section.title}
          subtitle={props.section.subtitle ?? null}
          listId={props.section.list ?? null}
          onOpenList={props.onOpenList}
          showAll={showsSeeAll()}
        />
      </If>
      <If
        when={
          props.section.layout === "hero" &&
          props.section.title.trim().length > 0 &&
          (!props.section.list || !props.onOpenList)
        }
      >
        <HeaderRow
          title={props.section.title}
          subtitle={props.section.subtitle ?? null}
          listId={props.section.list ?? null}
          onOpenList={props.onOpenList}
          showAll={showsSeeAll()}
        />
      </If>

      <If when={props.section.layout === "hero"}>
        <HeroBanner
          section={props.section}
          onOpenList={props.onOpenList}
          onOpenMedia={props.onOpenMedia}
          onPlayMedia={props.onPlayMedia}
        />
      </If>

      <If when={props.section.layout === "posters"}>
        <PosterRow media={props.section.media} onPress={rowPress()} />
      </If>

      <If when={props.section.layout === "backdrops"}>
        <BackdropRow media={props.section.media} onPress={rowPress()} />
      </If>

      <If when={gridLayout()}>
        <MediaGrid
          media={props.section.media}
          cols={gridCols()}
          ranked={props.section.ranked}
          onPress={rowPress()}
        />
      </If>

      <If when={props.section.layout === "live"}>
        <LiveGrid
          channels={props.section.live}
          cols={props.section.columns ?? 4}
          onPress={props.onPlayLive}
        />
      </If>

      <If when={props.section.layout === "tiles"}>
        <View class={`flex-row flex-wrap ${GAP.compact}`}>
          <Each of={props.section.tiles} key={(tile) => `${tile.list}|${tile.page ?? ""}|${tile.title}`}>
            {(tile) => (
              <TileChip
                tile={tile()}
                onPress={
                  tile().page && props.onOpenPage
                    ? () => props.onOpenPage?.(tile().page ?? "", tile().title)
                    : props.onOpenList
                      ? () => props.onOpenList?.(tile().list, tile().title)
                      : undefined
                }
              />
            )}
          </Each>
        </View>
      </If>

      <If when={props.section.layout === "people"}>
        <Scroll horizontal class="w-full" scrollbar={false}>
          <View class={`flex-row ${GAP.element} py-1`}>
            <Each of={props.section.people} key="index">
              {(person) => <PersonCard person={person()} />}
            </Each>
          </View>
        </Scroll>
      </If>

      <If when={props.section.layout === "images"}>
        <ImagesRow images={props.section.images} />
      </If>

      <If when={props.section.layout === "facts"}>
        <View>
          <FactsList facts={props.section.facts} />
        </View>
      </If>

      <If when={props.section.layout === "text"}>
        <View>
          <Card padded>
            <Text class="text-[14px] text-foreground">{props.section.text ?? ""}</Text>
          </Card>
        </View>
      </If>
    </View>
  );
}
