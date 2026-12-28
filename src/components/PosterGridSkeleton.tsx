// Loading placeholder for paginated poster grids (channel pages and catalog lists).
import { computed, View } from "nsh";
import { formFactor, Skeleton, GAP, gutterX } from "./ui";
import { posterSize } from "./MediaPoster";

/** Enough placeholders to cover the first screen of the poster grid on each form factor. */
function skeletonCount(): number {
  switch (formFactor()) {
    case "tv":
    case "desktop":
      return 30;
    case "tablet":
      return 20;
    default:
      return 12;
  }
}

export function PosterGridSkeleton() {
  const size = posterSize();
  const placeholders = computed(() => Array.from({ length: skeletonCount() }, (_, index) => index));
  return (
    <View class={`flex-row flex-wrap ${GAP.element} ${gutterX()}`} accessibilityElementsHidden>
      <Each of={placeholders()} key="index">
        {() => (
          <View class="flex-col gap-1.5" style={{ width: size.w }}>
            <Skeleton class="rounded-(--radius-artwork)" style={{ width: size.w, height: size.h }} />
            <Skeleton class="h-3 w-3/4" round />
          </View>
        )}
      </Each>
    </View>
  );
}
