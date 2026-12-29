// 播放详情 page (Catalog.detail): full-bleed backdrop, poster, title/tags/overview, play/episodes/favorite
// actions, facts, cast, stills, extra sections and related titles from Catalog.related().
import { computed, resource, Scroll, signal, Text, View } from "nsh";
import type { Media, Person } from "ntv-native";
import { AppImage } from "../../components/AppImage";
import { MediaPoster, posterSize } from "../../components/MediaPoster";
import { SectionView } from "../../components";
import {
  Button,
  Card,
  Empty,
  formFactor,
  GAP,
  gutterX,
  Page,
  Pressable,
  Skeleton,
} from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import { isFavorite, toggleFavorite } from "../../core/library/favorites";
import { findPluginById, loadMediaDetail, loadRelated } from "../../core/plugins";
import { playMediaDirect, playMediaPreferred } from "../../core/playback/direct";
import { matchHintsFromDetail } from "../../core/sources/match";
import { nav, type DetailRoute } from "../../router";

function bannerHeight(): number {
  switch (formFactor()) {
    case "tv":
      return 400;
    case "desktop":
      return 320;
    case "tablet":
      return 300;
    default:
      return 220;
  }
}

function posterBox(): { w: number; h: number } {
  switch (formFactor()) {
    case "tv":
      return { w: 200, h: 280 };
    case "desktop":
      return { w: 170, h: 240 };
    case "tablet":
      return { w: 160, h: 224 };
    default:
      return { w: 104, h: 146 };
  }
}

function titleSize(): number {
  switch (formFactor()) {
    case "tv":
      return 46;
    case "desktop":
      return 36;
    case "tablet":
      return 32;
    default:
      return 24;
  }
}

const DETAIL_PRELOAD_PX = 120;

function DetailRowSkeleton(props: { count: number; width: number; height: number; round?: boolean }) {
  return (
    <View class="flex-row gap-3 overflow-hidden px-2 py-1">
      <Each of={Array.from({ length: props.count }, (_, index) => index)} key="index">
        {(_, index) => (
          <Skeleton
            class="shrink-0"
            round={props.round}
            style={{
              width: props.width,
              height: props.height,
              opacity: Math.max(0.35, 1 - index() * 0.1),
            }}
          />
        )}
      </Each>
    </View>
  );
}

function DetailSkeleton() {
  const banner = () => {
    switch (formFactor()) {
      case "tv":
        return 400;
      case "desktop":
        return 320;
      case "tablet":
        return 300;
      default:
        return 220;
    }
  };
  const poster = posterBox();
  return (
    <View class={`flex-1 ${GAP.section} py-4`} accessibilityElementsHidden>
      <View class={gutterX()}>
        <Skeleton class="w-full rounded-(--radius)" style={{ height: banner() }} />
      </View>
      <View class={gutterX()}>
        <Card padded>
          <View class="flex-row items-start gap-4">
            <Skeleton class="shrink-0 rounded-(--radius)" style={{ width: poster.w, height: poster.h }} />
            <View class="min-w-0 flex-1 flex-col gap-3">
              <Skeleton class="h-7 w-2/3" round />
              <Skeleton class="h-4 w-1/3" round />
              <Skeleton class="h-4 w-1/4" round />
              <View class="flex-row gap-2 pt-2">
                <Skeleton class="h-9 w-24 rounded-full" />
                <Skeleton class="h-9 w-20 rounded-full" />
                <Skeleton class="h-9 w-20 rounded-full" />
              </View>
            </View>
          </View>
        </Card>
      </View>
      <View class={gutterX()}>
        <Card padded>
          <View class="flex-col gap-3">
            <Skeleton class="h-4 w-3/4" round />
            <Skeleton class="h-4 w-2/3" round />
            <Skeleton class="h-4 w-1/2" round />
          </View>
        </Card>
      </View>
      <View class={`flex-col ${GAP.compact}`}>
        <View class={gutterX()}>
          <Skeleton class="h-6 w-24" round />
        </View>
        <DetailRowSkeleton count={6} width={formFactor() === "phone" ? 78 : 96} height={formFactor() === "phone" ? 56 : 72} round />
      </View>
      <View class={`flex-col ${GAP.compact}`}>
        <View class={gutterX()}>
          <Skeleton class="h-6 w-20" round />
        </View>
        <DetailRowSkeleton count={4} width={240} height={135} />
      </View>
    </View>
  );
}

function stillWidth(): number {
  switch (formFactor()) {
    case "phone":
      return 160;
    case "tablet":
      return 220;
    default:
      return 240;
  }
}

function StillCard(props: { src: string }) {
  const width = stillWidth();
  return (
    <View
      class="overflow-hidden rounded-(--radius) bg-secondary"
      style={{ width, height: Math.round((width * 9) / 16) }}
    >
      <AppImage src={props.src} style={{ objectFit: "cover" }} class="w-full h-full" />
    </View>
  );
}

function CastCard(props: { person: Person }) {
  const size = () => (formFactor() === "phone" ? 56 : 72);
  return (
    <View class="items-center gap-1" style={{ width: formFactor() === "phone" ? 78 : 96 }}>
      <View
        class="overflow-hidden items-center justify-center rounded-full bg-secondary"
        style={{ width: size(), height: size() }}
      >
        <If when={props.person.avatar ?? null}>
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

export function MediaDetailPage(props: { route: DetailRoute }) {
  const scrollY = signal(0);
  const viewportH = signal(0);
  const castTop = signal(Number.MAX_SAFE_INTEGER);
  const extraTop = signal(Number.MAX_SAFE_INTEGER);
  const stillsTop = signal(Number.MAX_SAFE_INTEGER);
  const relatedTop = signal(Number.MAX_SAFE_INTEGER);
  const near = (top: () => number) => top() <= scrollY() + viewportH() + DETAIL_PRELOAD_PX;
  const handleScroll = (event: { offset: { y: number }; size: { height: number } }) => {
    scrollY.set(event.offset.y);
    viewportH.set(event.size.height);
  };

  const plugin = computed(() => {
    const language = uiLanguage();
    return findPluginById(language, props.route.pluginId);
  });

  const detail = resource(
    () => {
      const info = plugin();
      return info ? { info, id: props.route.mediaId } : null;
    },
    (input, info) => (input ? loadMediaDetail(input.info, input.id, info.signal) : Promise.resolve(null)),
  );

  const related = resource(
    () => {
      const info = plugin();
      const media = detail()?.media;
      return info && media ? { info, id: media.id } : null;
    },
    (input, info) => (input ? loadRelated(input.info, input.id, info.signal) : Promise.resolve([] as Media[])),
  );

  const relatedItems = () => (related() ?? []).slice(0, 8);
  const favorite = () => isFavorite(props.route.mediaId);
  const openList = (listId: string, title: string) => {
    const info = plugin();
    if (info) nav.openCatalogList(info.id, listId, title);
  };
  const openMedia = (media: Media) => {
    const info = plugin();
    // Replace the current detail page instead of stacking another one, so its images and resource
    // data do not stay alive behind the newly opened detail page.
    if (info) nav.replace({ name: "detail", pluginId: info.id, mediaId: media.id, title: media.title });
  };
  const openEpisodes = () => {
    const info = plugin();
    const loaded = detail();
    if (!info) return;
    // A catalog entry with its own play URLs has no need for playback-source matching.
    if (loaded && playMediaDirect(info.id, loaded.media)) return;
    nav.openEpisodes(
      info.id,
      props.route.mediaId,
      props.route.title,
      loaded ? matchHintsFromDetail(loaded) : undefined,
    );
  };
  const openPlay = () => {
    const info = plugin();
    const loaded = detail();
    if (!info) return;
    const hints = loaded ? matchHintsFromDetail(loaded) : undefined;
    if (loaded && playMediaPreferred(info.id, loaded.media, props.route.mediaId, hints)) return;
    nav.openEpisodes(info.id, props.route.mediaId, props.route.title, hints);
  };
  const toggleFav = () => {
    const d = detail();
    if (d) toggleFavorite(d.media, props.route.pluginId);
  };
  const retry = () => detail.refetch();

  return (
    <Page title={props.route.title} onBack={() => nav.pop()} popOnBack>
      <Scroll class="flex-1" onScroll={handleScroll} onLayout={({ bounds }) => viewportH.set(bounds.size.height)} scrollEventThrottle={100}>
        <View class={`flex-1 ${GAP.section} py-4`}>
          <If when={!plugin()}>
            <Empty icon="alert" title={t("plugins.missing")}>
              <Button label={t("common.back")} variant="secondary" onPress={() => nav.pop()} />
            </Empty>
          </If>

          <If when={!!plugin()}>
            <If when={detail.loading() && !detail()}>
              <DetailSkeleton />
            </If>

            <If when={detail.error() !== undefined && !detail()}>
              <Empty icon="alert" title={t("media.load_failed")} description={errorMessage(detail.error())}>
                <Button label={t("common.retry")} variant="secondary" onPress={retry} />
              </Empty>
            </If>

            <If when={!detail.loading() && detail.error() === undefined && !detail()}>
              <Empty icon="film" title={t("media.not_found")}>
                <Button label={t("common.back")} variant="secondary" onPress={() => nav.pop()} />
              </Empty>
            </If>

            <If when={detail() !== null && detail() !== undefined}>
              {() => {
                const d = () => detail()!;
                const media = () => d().media;
                return (
                  <>
                    <View class={gutterX()}>
                      <View class="relative w-full overflow-hidden rounded-(--radius) bg-secondary" style={{ height: bannerHeight() }}>
                        <If
                          when={media().backdrop ?? media().poster ?? null}
                          else={
                            <View class="absolute inset-0 items-center justify-center">
                              <Text class="text-[22px] text-muted-foreground">{media().title}</Text>
                            </View>
                          }
                        >
                          {(src) => (
                            <AppImage
                              src={src()}
                              style={{ objectFit: "cover" }}
                              class="absolute inset-0 w-full h-full"
                              accessibilityLabel={media().title}
                            />
                          )}
                        </If>
                        <View
                          class="absolute inset-0"
                          style={{
                            backgroundImage:
                              "linear-gradient(180deg, rgba(7,9,12,0.35) 0%, rgba(7,9,12,0.25) 32%, rgba(7,9,12,0.92) 100%)",
                          }}
                        />
                        <View class="absolute inset-x-0 bottom-0 flex-row items-end gap-6 p-6">
                          <View
                            class="overflow-hidden items-center justify-center rounded-(--radius) bg-secondary"
                            style={{ width: posterBox().w, height: posterBox().h }}
                          >
                            <If when={media().poster ?? null}>
                              {(src) => (
                                <AppImage
                                  src={src()}
                                  style={{ objectFit: "cover" }}
                                  class="w-full h-full"
                                  accessibilityLabel={media().title}
                                />
                              )}
                            </If>
                          </View>
                          <View class="min-w-0 flex-1 flex-col gap-2">
                            <Text class="font-bold text-foreground line-clamp-2" style={{ fontSize: titleSize() }}>
                              {media().title}
                            </Text>
                            <View class="flex-row flex-wrap items-center gap-2">
                              <If when={media().rating ?? null}>
                                {(rating) => (
                                  <View class="rounded-lg bg-warning/20 px-2 py-1">
                                    <Text class="text-[13px] font-bold text-warning">{rating().toFixed(1)}</Text>
                                  </View>
                                )}
                              </If>
                              <If when={media().year ?? null}>
                                {(year) => <Text class="text-[13px] text-muted-foreground">{year()}</Text>}
                              </If>
                              <If when={d().runtime ?? null}>
                                {(runtime) => <Text class="text-[13px] text-muted-foreground">{runtime()}</Text>}
                              </If>
                              <If when={d().episodeCount ?? null}>
                                {(count) => <Text class="text-[13px] text-muted-foreground">{t("media.episodes.other", { count: count() })}</Text>}
                              </If>
                              <If when={d().genres.length > 0}>
                                <Text class="text-[13px] text-muted-foreground">{d().genres.join(" · ")}</Text>
                              </If>
                            </View>
                            <If when={media().overview ?? null}>
                              {(overview) => <Text class="text-[14px] text-muted-foreground line-clamp-2">{overview()}</Text>}
                            </If>
                            <View class="flex-row flex-wrap items-center gap-2 pt-1">
                              <Button label={t("detail.play")} icon="play" variant="primary" onPress={openPlay} />
                              <Button
                                label={favorite() ? t("media.unfavorite") : t("media.favorite")}
                                icon="heart"
                                iconTone={favorite() ? "highlight" : undefined}
                                variant="secondary"
                                onPress={toggleFav}
                              />
                              <Button label={t("detail.episodes")} icon="list" variant="secondary" onPress={openEpisodes} />
                            </View>
                          </View>
                        </View>
                      </View>
                    </View>

                    {/* Facts */}
                    <View class={gutterX()}>
                      <Card padded>
                        <View class={`flex-col ${GAP.compact}`}>
                          <If when={d().genres.length > 0}>
                            <View class="flex-row items-start gap-3">
                              <Text class="w-[72px] shrink-0 text-[13px] text-muted-foreground">{t("detail.genres")}</Text>
                              <Text class="flex-1 text-[13px] text-foreground">{d().genres.join(" / ")}</Text>
                            </View>
                          </If>
                          <If when={d().countries.length > 0}>
                            <View class="flex-row items-start gap-3">
                              <Text class="w-[72px] shrink-0 text-[13px] text-muted-foreground">{t("detail.countries")}</Text>
                              <Text class="flex-1 text-[13px] text-foreground">{d().countries.join(" / ")}</Text>
                            </View>
                          </If>
                          <If when={d().aliases.length > 0}>
                            <View class="flex-row items-start gap-3">
                              <Text class="w-[72px] shrink-0 text-[13px] text-muted-foreground">{t("detail.aliases")}</Text>
                              <Text class="flex-1 text-[13px] text-foreground">{d().aliases.join(" / ")}</Text>
                            </View>
                          </If>
                        </View>
                      </Card>
                    </View>

                    {/* Cast */}
                    <If when={d().cast.length > 0 || d().directors.length > 0}>
                      <View class={`flex-col ${GAP.compact}`} onLayout={({ bounds }) => castTop.set(bounds.origin.y)}>
                        <Text class={`text-[21px] font-bold text-foreground ${gutterX()}`}>{t("detail.cast")}</Text>
                        <If
                          when={near(castTop)}
                          else={
                            <DetailRowSkeleton
                              count={6}
                              width={formFactor() === "phone" ? 78 : 96}
                              height={formFactor() === "phone" ? 56 : 72}
                              round
                            />
                          }
                        >
                          <If
                            when={formFactor() === "tv"}
                            else={
                              <View class={`${gutterX()} flex-row flex-wrap ${GAP.element} py-1`}>
                                <Each of={[...d().directors, ...d().cast]} key="index">
                                  {(person) => <CastCard person={person()} />}
                                </Each>
                              </View>
                            }
                          >
                            <View class={gutterX()}>
                              <Scroll horizontal class="w-full" scrollbar={false}>
                                <View class={`flex-row ${GAP.element} py-1`}>
                                  <Each of={[...d().directors, ...d().cast]} key="index">
                                    {(person) => <CastCard person={person()} />}
                                  </Each>
                                </View>
                              </Scroll>
                            </View>
                          </If>
                        </If>
                      </View>
                    </If>

                    {/* Stills */}
                    <If when={d().backdrops.length > 0}>
                      <View class={`flex-col ${GAP.compact}`} onLayout={({ bounds }) => stillsTop.set(bounds.origin.y)}>
                        <View class={`flex-row items-center justify-between ${gutterX()}`}>
                          <Text class="text-[21px] font-bold text-foreground">{t("detail.stills")}</Text>
                        </View>
                        <If
                          when={near(stillsTop)}
                          else={<DetailRowSkeleton count={4} width={stillWidth()} height={Math.round((stillWidth() * 9) / 16)} />}
                        >
                          <If
                            when={formFactor() === "tv"}
                            else={
                              <View class={`${gutterX()} flex-row flex-wrap ${GAP.element} py-1`}>
                                <Each of={d().backdrops} key="index">
                                  {(src) => <StillCard src={src()} />}
                                </Each>
                              </View>
                            }
                          >
                            <View class={gutterX()}>
                              <Scroll horizontal class="w-full" scrollbar={false}>
                                <View class={`flex-row ${GAP.element} py-1`}>
                                  <Each of={d().backdrops} key="index">
                                    {(src) => <StillCard src={src()} />}
                                  </Each>
                                </View>
                              </Scroll>
                            </View>
                          </If>
                        </If>
                      </View>
                    </If>

                    {/* Extra sections returned by the plugin */}
                    <If when={d().sections.some((section) => !section.builtin)}>
                      <View onLayout={({ bounds }) => extraTop.set(bounds.origin.y)}>
                        <If
                          when={near(extraTop)}
                          else={
                            <View class={gutterX()}>
                              <DetailRowSkeleton count={4} width={posterSize().w} height={posterSize().h} />
                            </View>
                          }
                        >
                          <Each of={d().sections.filter((section) => !section.builtin)} key={(section) => `${section.layout}:${section.id}`}>
                            {(section) => <SectionView section={section()} onOpenList={openList} onOpenMedia={openMedia} />}
                          </Each>
                        </If>
                      </View>
                    </If>

                    {/* Related */}
                    <If when={relatedItems().length > 0}>
                      <View class={`flex-col ${GAP.compact}`} onLayout={({ bounds }) => relatedTop.set(bounds.origin.y)}>
                        <Text class={`text-[21px] font-bold text-foreground ${gutterX()}`}>{t("detail.related")}</Text>
                        <If
                          when={near(relatedTop)}
                          else={<DetailRowSkeleton count={6} width={posterSize().w} height={posterSize().h} />}
                        >
                          <View class={gutterX()}>
                            <Scroll horizontal class="w-full" scrollbar={false}>
                              <View class={`flex-row ${GAP.element} py-1`}>
                                <Each of={relatedItems()} key={(item) => item.id}>
                                  {(item) => (
                                    <Pressable
                                      onPress={() => openMedia(item())}
                                      accessibilityLabel={item().title}
                                      class="rounded-(--radius)"
                                    >
                                      <MediaPoster media={item()} />
                                    </Pressable>
                                  )}
                                </Each>
                              </View>
                            </Scroll>
                          </View>
                        </If>
                      </View>
                    </If>
                  </>
                );
              }}
            </If>
          </If>
        </View>
      </Scroll>
    </Page>
  );
}
