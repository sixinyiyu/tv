// Virtualized poster grid shared by search results and catalog lists. Rows are recycled by the native
// `List`, so only the cards near the viewport exist, while the column count follows the measured width.
import { computed, List, signal, Text, View } from "nsh";
import type { Media } from "ntv-native";
import { Button, formFactor, GAP, gutter, gutterX, Pressable, Spinner, TabBarSpacer } from "./ui";
import { EndOfList } from "./EndOfList";
import { MediaPoster, posterSize } from "./MediaPoster";
import { t } from "../core/i18n";

const GRID_GAP = 12;

export interface VirtualPosterGridProps {
  items: Media[];
  onOpen: (media: Media) => void;
  onLoadMore?: () => void;
  loading?: boolean;
  hasMore?: boolean;
  error?: string | null;
  onRetry?: () => void;
  showEnd?: boolean;
}

export function VirtualPosterGrid(props: VirtualPosterGridProps) {
  const width = signal(0);
  const columns = computed(() => {
    const size = posterSize();
    const available = Math.max(size.w, width() - gutter() * 2);
    return Math.max(1, Math.floor((available + GRID_GAP) / (size.w + GRID_GAP)));
  });
  const contentStyle = computed(() => ({
    paddingHorizontal: gutter(),
    paddingTop: 4,
    paddingBottom: 24,
    rowGap: GRID_GAP,
    columnGap: GRID_GAP,
  }));
  const itemSize = computed(() => posterSize().h + 68);
  const phone = () => formFactor() === "phone";

  return (
    <List
      class="flex-1"
      each={props.items}
      numColumns={columns()}
      keyExtractor={(item) => item.id}
      estimatedItemSize={itemSize()}
      contentStyle={contentStyle()}
      onLayout={({ bounds }) => width.set(bounds.size.width)}
      onLoadMore={props.onLoadMore}
      loadMoreThreshold={1.2}
      footer={() => (
        <View class={`flex-col ${GAP.compact} pb-4 pt-3`}>
          <If when={props.loading && props.items.length > 0}>
            <View class={`${gutterX()} flex-row items-center justify-center gap-2 py-2`}>
              <Spinner size="sm" tone="muted" />
              <TextHint label={t("common.loading")} />
            </View>
          </If>
          <If when={props.error !== null && props.error !== undefined && props.items.length > 0}>
            <View class={`${gutterX()} flex-row items-center justify-center gap-2`}>
              <TextHint label={props.error ?? t("common.failed")} />
              <If when={!!props.onRetry}>
                <Button label={t("common.retry")} variant="secondary" size="sm" onPress={() => props.onRetry?.()} />
              </If>
            </View>
          </If>
          <If when={props.hasMore && !props.loading && props.error === null}>
            <View class={gutterX()}>
              <Button
                label={t("common.load_more")}
                variant="secondary"
                size="sm"
                onPress={() => props.onLoadMore?.()}
              />
            </View>
          </If>
          <If when={props.showEnd && !props.hasMore && !props.loading && props.error === null && props.items.length > 0}>
            <EndOfList />
          </If>
          <If when={phone()}>
            <TabBarSpacer />
          </If>
        </View>
      )}
    >
      {(item) => (
        <Pressable
          onPress={() => props.onOpen(item())}
          accessibilityLabel={item().title}
          class="rounded-(--radius)"
        >
          <MediaPoster media={item()} />
        </Pressable>
      )}
    </List>
  );
}

function TextHint(props: { label: string }) {
  return <Text class="text-[12px] text-muted-foreground">{props.label}</Text>;
}
