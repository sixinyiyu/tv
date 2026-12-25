// Loading placeholder for paginated poster grids (channel pages and catalog lists).
import { View } from "nsh";
import { Skeleton, GAP, gutterX } from "./ui";
import { posterSize } from "./MediaPoster";

export function PosterGridSkeleton() {
  const size = posterSize();
  return (
    <View class={`flex-row flex-wrap ${GAP.element} ${gutterX()}`} accessibilityElementsHidden>
      <Each of={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]} key="index">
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
