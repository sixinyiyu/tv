// Route wrapper for a declarative catalog page (`Catalog.page()`): resolves the catalog plugin and
// renders the shared CatalogPageView inside a Page (so back navigation works on every form factor).
import { computed } from "nsh";
import { Button, Empty, formFactor, Page } from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { listPlugins } from "../../core/plugins";
import { nav, type CatalogPageRoute as Route } from "../../router";
import { CatalogPageView } from "./CatalogPageView";

export function CatalogPageRoute(props: { route: Route }) {
  const plugin = computed(() => {
    const language = uiLanguage();
    return listPlugins(language).find((item) => item.id === props.route.pluginId) ?? null;
  });

  return (
    <Page title={props.route.title} onBack={() => nav.pop()} popOnBack>
      <If when={!plugin()}>
        <Empty icon="alert" title={t("plugins.missing")}>
          <Button label={t("common.back")} variant="secondary" onPress={() => nav.pop()} />
        </Empty>
      </If>
      <If when={!!plugin()}>
        <CatalogPageView
          plugin={plugin()!}
          pageId={props.route.pageId}
          title={props.route.title}
          onBack={formFactor() === "desktop" ? () => nav.pop() : undefined}
        />
      </If>
    </Page>
  );
}
