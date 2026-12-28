# NTV 精简骨架（NSH）

基于 [Native Shell（NSH）](https://github.com/longbridge/nsh) **0.11.0**（TSX + nshm Rust，mixed 模式）的精简应用骨架：保留最小可运行的布局、页面、组件、设计系统、核心基础设施、原生扩展与示例页面，用于后续按页面/模块扩展。

> 本仓库为精简骨架分支：原项目的大量业务页面、组件、文档与 CI 流水线已移除，仅保留骨架代码、`ext/` 原生扩展、`plugin-sdk/`、`tools/`、`locales/`、`assets/` 等运行与构建所需内容。

## 项目文档

- [精选目录首页 JSON 格式（letv.curated/v1）](docs/curated-catalog.md)

---

## 1. 骨架结构

```
.
├── App.tsx                     # 应用入口（nsh 约定）：挂载 <Window> + 根 NavStack + 启动遮罩
├── nsh.json                    # 应用清单：包名 com.letv.app、版本、图标、Rust 扩展、schemes/fileTypes、Android 选项
├── theme.json                  # 设计 token：light/dark 两套色板 + radius / radius-artwork
├── tsconfig.json               # 继承 .nsh/tsconfig.json，排除 plugin-sdk 与 node_modules
├── Cargo.lock                  # 应用打包所用 Rust 依赖锁文件（由 tools/rust-lock.mjs 同步到 .nsh 工作区）
├── rust-toolchain.toml         # Rust 工具链锁定
├── nsh.lock                    # nsh 组件锁
├── locales/                    # 界面文案（按领域拆分的 JSON，en + zh，`_version: 2`）
├── assets/                     # 图标（Android 自适应 / Windows）与启动图
├── src/
│   ├── router.ts               # 路由与导航：Route 类型、根导航栈、nav.push/pop/replace
│   ├── layouts/                # 布局（Layout）：各设备形态的根页面结构
│   │   ├── index.ts
│   │   ├── PhoneLayout.tsx     # 手机布局：底部 Tab（首页 / 插件 / 设置）
│   │   └── TvLayout.tsx        # TV 布局：左侧可聚焦导航栏 + 内容区（遥控器 D-pad 可操作）
│   ├── pages/                  # 业务页面（Page）：每个页面一个目录
│   │   ├── home/
│   │   │   ├── HomePage.tsx    # 首页：按所选媒体库插件的 Section[] 动态渲染
│   │   │   ├── logic.ts        # 页面内纯逻辑（Section 过滤、行 key）
│   │   │   └── home.test.tsx
│   │   ├── plugins/
│   │   │   └── PluginsPage.tsx # 插件管理：首页来源、已装插件与配置、插件仓库（index.json）与安装
│   │   ├── catalog/
│   │   │   └── CatalogListPage.tsx # 媒体库插件列表页（catalog.list 分页、加载更多）
│   │   └── settings/
│   │       └── SettingsPage.tsx    # 版本信息 + 电视模式切换
│   ├── components/             # 组件（Components）
│   │   ├── ui/                 # 基础控件库 / 设计系统（页面只能从这里取控件）
│   │   │   ├── index.ts        # 统一导出入口
│   │   │   ├── layout.ts       # 形态（phone/tablet/desktop/tv）、边距、列数、宽屏判断
│   │   │   ├── spacing.ts      # 4pt 语义间距体系（SPACE/GAP/PAD/LAYOUT_SPACE）
│   │   │   ├── page.tsx        # Page / PageBody / PaneLevel / DesktopChrome
│   │   │   ├── button.tsx / surface.tsx / spinner.tsx / typography.tsx / icon.tsx
│   │   │   ├── glass.tsx       # 液态玻璃 / 毛玻璃材质
│   │   │   ├── interaction.tsx / motion.ts / pending.ts / selector.ts
│   │   │   ├── tab-layout.tsx  # 手机底部 Tab 布局与滑动胶囊
│   │   │   └── launch-cover.tsx # 启动遮罩
│   │   ├── index.ts
│   │   ├── DesktopTitleBar.tsx # 桌面端自绘标题栏（desktop={{ windowDrag: true }}，可拖动窗口到其他显示屏）
│   │   ├── SectionCard.tsx     # 业务组件（跨页面复用）
│   │   └── SectionView.tsx     # 按 Section.layout 渲染 hero/posters/backdrops/row1-row4/list/live/tiles/people/images/facts/text
│   └── core/                   # 跨模块基础设施（不依赖 pages/components/layouts）
│       ├── i18n.ts             # t() / tn() / uiLanguage()
│       ├── lib/                # 纯逻辑：async / cache / error / plugin-index.ts / plugin-source.ts
│       ├── plugins/            # 插件注册表与持久化：store.ts（已装插件/仓库/配置/首页来源）+ registry.ts
│       ├── store/              # 持久化基座：persist.ts（persisted()）
│       └── prefs/              # 设备偏好：tv-mode.ts、tabs.ts（根 Tab）
├── ext/                        # Rust 原生扩展（nshm native modules）
│   ├── ntv-native/             # 插件运行时（QuickJS 沙箱）、Stremio、备份、片库索引文件
│   │   └── plugins/            # 内置 JS 插件：douban / tmdb / maccms / webdav / live_m3u / curated
│   ├── ntv-player/             # 统一 LGPL libmpv 播放器、媒体网关、投屏、下载、去广告
│   ├── ntv-torrent/            # 内置 librqbit P2P 引擎
│   └── ntv-i18n/               # Rust 侧文案
├── plugin-sdk/                 # 插件作者工具（独立 npm 包）：ntvp CLI、类型定义、模板、示例
├── tools/                      # 构建/发布/审计脚本（rust-lock、locales、check-plugins、release-*、mpv-windows 等）
├── tests/                      # 跨模块无头测试（tests/app.test.tsx、tests/plugins.test.tsx）
└── src/README.md               # src 目录约定与依赖方向
```

### 目录职责速览

| 目录 | 职责 | 说明 |
|---|---|---|
| `src/router.ts` | 路由与导航 | `Route` 类型 + 根导航栈（`createNavStack`）+ `nav.push/pop/replace` |
| `src/layouts/` | **布局（Layout）** | 各设备形态（手机 / 平板 / 桌面 / TV）的**根页面结构**：Tab、侧栏、顶栏、内容区如何摆放。当前有 `PhoneLayout`（底部 Tab：首页 / 插件 / 设置）与 `TvLayout`（左侧可聚焦按钮导航，遥控器 D-pad 可操作）；`App.tsx` 用 `<If when={isTv()}>` 在两者间切换（`formFactor()` 跟随 `tv-mode.ts`，设置页可手动切换电视模式） |
| `src/pages/` | **业务页面（Pages）** | 每个页面一个目录（如 `pages/home/`、`pages/settings/`）：页面组件 + 页面内逻辑 + 测试。页面最外层必须是 `Page`（`NavStack` 要求） |
| `src/components/` | **组件（Components）** | 分两层：`components/ui/` 是基础控件库/设计系统（页面与业务组件只从这里取控件与布局 token）；`components/*.tsx` 是跨页面复用的业务组件（如 `SectionCard`）。页面内专用的组件可放页面目录下 |
| `src/core/` | 跨模块基础设施 | `i18n.ts`（文案）、`lib/`（纯逻辑：缓存/异步/错误/插件仓库 index 解析与下载）、`plugins/`（插件注册表、安装/卸载、首页来源、配置持久化）、`store/`（持久化基座 `persisted()`）、`prefs/`（设备本地偏好） |

### 依赖方向（单向）

- `App.tsx` / `src/router.ts` / `src/layouts/**` → `src/pages/**`、`src/components/**`、`src/core/**`
- `src/pages/**` → 自身、`src/components/**`（含 `components/ui/**`）、`src/core/**`
- `src/core/**` → 不依赖 `pages`、`components`、`layouts`
- `src/components/ui/**` → 不依赖 `pages`、`layouts`、业务组件；只依赖 `src/core` 的纯函数与偏好
- `src/components/**`（业务组件）→ `src/components/ui/**`、`src/core/**`；不依赖 `pages`、`layouts`

### 其他约定

- 根目录 `App.tsx`、`nsh.json`、`theme.json`、`locales/`、`tsconfig.json` 为 nsh 约定，保持原位。
- `ext/`（Rust extensions）、`plugin-sdk/`、`tools/` 路径保持不变（构建与发布脚本引用）。
- 测试文件使用 `*.test.tsx`（`nsh test` 自动发现）：页面/组件单元测试放对应目录内，跨模块流程测试放 `tests/`。
- 页面最外层必须是 `Page`（`NavStack` 要求）。

---

## 2. 如何编写页面与逻辑

### 2.1 新增一个页面

在 `src/pages/<name>/` 下组织（参考 `src/pages/home/`）：

```
src/pages/<name>/
├── <Name>Page.tsx      # 页面组件（最外层为 <Page>）
├── logic.ts            # 页面内纯函数/常量（可单测）
├── store.ts            # 页面状态（基于 core/store/persist.ts，可选）
└── <name>.test.tsx     # 页面单元测试
```

页面示例（`src/pages/home/HomePage.tsx`，动态首页的骨架）：

```tsx
import { computed, resource, Scroll, Text, View } from "nsh";
import type { Section } from "ntv-native";
import { SectionView } from "../../components";
import { t, uiLanguage } from "../../core/i18n";
import { homeCatalog, loadHomeSections } from "../../core/plugins";
import { GAP, gutterX, isTv, TabBarSpacer } from "../../components/ui";
import { nav } from "../../router";

export function HomePage() {
  const catalog = computed(() => homeCatalog(uiLanguage()));
  const home = resource(
    () => catalog(),
    (plugin, info) => (plugin ? loadHomeSections(plugin, info.signal) : Promise.resolve<Section[]>([])),
  );
  const openList = (listId: string, title: string) => {
    const plugin = catalog();
    if (plugin) nav.openCatalogList(plugin.id, listId, title);
  };
  return (
    <Scroll class="flex-1">
      <View class={`flex-1 ${GAP.section} py-4`}>
        <View class={`flex-row items-center justify-between ${gutterX()}`}>
          <Text class="text-[22px] font-bold text-foreground">{t("main.home")}</Text>
        </View>
        <Each of={home() ?? []} key={(section) => `${section.layout}:${section.id}`}>
          {(section) => <SectionView section={section()} onOpenList={openList} />}
        </Each>
      </View>
      <If when={!isTv()}>
        <TabBarSpacer />
      </If>
    </Scroll>
  );
}
```

### 2.2 新增一个组件

- 跨页面复用的业务组件放 `src/components/`，并在 `src/components/index.ts` 导出；
- 仅单个页面使用的组件放在该页面目录下（如 `src/pages/<name>/components/`）；
- 组件只从 `src/components/ui` 取基础控件，不直接使用 `nsh/base` 控件，不硬编码颜色/圆角/字号。

```tsx
// src/components/SectionCard.tsx
import { Text, View } from "nsh";
import { Card, GAP, SectionHeader } from "./ui";

export function SectionCard(props: { title: string; description?: string }) {
  return (
    <Card padded>
      <View class={GAP.compact}>
        <SectionHeader title={props.title} />
        {props.description ? <Text class="text-[13px] text-muted-foreground">{props.description}</Text> : null}
      </View>
    </Card>
  );
}
```

### 2.3 新增一个布局（设备形态）

- 布局放 `src/layouts/`，命名 `PhoneLayout` / `TabletLayout` / `DesktopLayout` / `TvLayout`；
- 布局负责根页面的骨架（Tab、侧栏、顶栏、内容区），内容区渲染 `src/pages/` 里的页面；
- 按 `src/components/ui/layout.ts` 的 `formFactor()` 选用对应布局：`App.tsx` 用 `<If when={isTv()} else={<PhoneLayout />}><TvLayout /></If>` 在手机与 TV 之间切换（条件分支要用 `<If>`/响应式表达式，组件函数体里的一次性 `if` 不会随信号变化重跑）；
- 根 Tab 状态放在 `src/core/prefs/tabs.ts`（`rootTab` / `selectRootTab`），页面之间互相跳转（如首页空态去「插件」）也用它。

### 2.4 编写要点

- **控件只从 `src/components/ui` 取**，不要直接用 `nsh/base` 控件或硬编码颜色/圆角/字号；颜色与圆角来自 `theme.json`（可被主题插件覆盖）。
- **文案用 `t()` / `tn()`**（`src/core/i18n.ts`），在渲染时调用而不是模块顶层缓存；新文案在 `locales/` 对应领域 JSON 中同时写 `en` 与 `zh`，改完运行 `node tools/locales.mjs` 校验。
- **列表用 `<Each>`、条件用 `<If>`**（nsh 内置全局组件），不要在 JSX 里直接 `.map`。
- **间距用 `GAP` / `PAD_X` / `PAD_Y` / `LAYOUT_SPACE`**，布局与形态适配从 `src/components/ui/layout.ts` 读取（`FORM`、`gutterX()`、`isTv()`、`posterColumns()` 等）。
- **导航**：通过 `src/router.ts` 的 `nav.push / pop / replace`；新增路由时在 `Route` 联合类型与布局/路由分发处登记。
- **状态**：用 `src/core/store/persist.ts` 的 `persisted(key, initial, parse)`，存储键带版本号（如 `ntv.xxx.v1`），结构变更换新键、不做迁移。
- **页面必须包在 `Page` 中**（`src/components/ui/page.tsx`），并作为 `NavStack` 路由渲染的最外层；根布局使用 `bar="none"`。

### 2.5 TV 端与遥控器操作

- **支持遥控器操作的是「可聚焦控件」**：所有 `Button` / `IconButton` / `Pressable` / `ListItem` / `Input` 都是原生可聚焦控件，nsh Android 端的焦点系统（`Focusable` / `KeyDispatch`，`KEYCODE_DPAD_*`）负责 D-pad 在它们之间移动、OK/Enter 触发；`ui/interaction.tsx` 已提供 10-foot 焦点环（3pt `focus-visible:ring-foreground`）和聚焦放大（`tvFocusStyle`：控制件 1.03 / 卡片 1.04）。
- **`TvLayout`（`src/layouts/TvLayout.tsx`）**：TV 形态不再使用手机那条「手指拖动的底部胶囊」`BottomBar`（它只响应触摸/拖拽，遥控器进不去），而是左侧竖排的 `Button` 导航（首页 / 插件 / 设置）+ 内容区；上/下在菜单项间移动，右进入页面内控件，OK 切换。
- **如何进入 TV 布局**：Android TV（`platform.idiom === "tv"`）自动进入；手机/平板上可在「设置 → 电视模式」切到 `开启`/`自动`/`关闭`（`src/core/prefs/tv-mode.ts`，设备本地，不随备份同步）。
- **桌面端窗口拖动**：Windows/macOS/Linux 用隐藏标题栏（`titleBar: { style: "hidden" }`），由 `src/components/DesktopTitleBar.tsx` 自绘顶部 44pt 标题栏并设置 `desktop={{ windowDrag: true }}`：按住可把窗口拖到另一块显示屏，双击最大化；系统的最小化/最大化/关闭按钮仍由 NSH 绘制在标题栏右侧，`titleBar()` 的 `left/right` 用来避让它们。不要在隐藏标题栏的桌面应用里省掉可拖拽区域，否则窗口无法移动。
- 首页卡片、列表项、插件管理里的按钮/输入框均为可聚焦控件；后续恢复详情/播放页时也应沿用 `Pressable` / `Button`，不要用裸 `View` 绑定 `onPress`。

### 2.6 运行与调试

```sh
nsh check     # cargo check + tsc
nsh build     # 打 JS bundle（会报 tsc 看不到的问题：未知类名、View 裸文本）
nsh test      # 各 crate 的 cargo test + *.test.tsx 无头测试
nsh run       # Windows 桌面开发宿主（支持热更新）
```

> 本机若 nsh 拉取 TypeScript 7 失败（SWG 证书拦 npmjs），可用已解压的编译器：`NSH_TSC=~/.local/share/nsh-ts7/package/lib/tsc nsh check`（`nsh test` 同样生效；`node tools/check-plugins.mjs` 用的是 `NTV_TSC`）。

---

## 3. 如何实现插件

NTV 的插件是**单个 JavaScript 文件**（ES 模块），在 `ext/ntv-native` 的 QuickJS 沙箱中执行，不需要改应用或重新打包。内置插件（`ext/ntv-native/plugins/`：`douban.js`、`tmdb.js`、`maccms.js`、`webdav.js`、`live_m3u.js`、`curated.js`）与第三方插件遵守同一份约定。

### 3.1 插件文件结构

```js
// ==NTVPlugin==
// @id          hello-catalog
// @name        你好媒体库
// @name:en     Hello Catalog
// @version     1
// @api         2
// @provides    catalog
// @description 最小媒体库插件
// @hosts       api.example.com
// @setting     API_KEY secret API 密钥
// ==/NTVPlugin==

export const catalog = {
  home() {
    return [{ id: "hot", title: "热门", layout: "posters", list: "hot" }];
  },
  list(id, page) {
    return { items: [], hasMore: false };
  },
  detail(id) {
    return null;
  },
  search(keyword, page) {
    return { items: [], hasMore: false };
  },
};
```

### 3.2 清单（声明块）

`// ==NTVPlugin==` 到 `// ==/NTVPlugin==`，每行必须是 `//` 注释，字段一行一个：

| 字段 | 说明 |
|---|---|
| `@id` / `@name` / `@version` / `@api` | 必填；`@api` 目前为 `2`，必须与应用一致 |
| `@provides` | 扩展点：`catalog`、`source`、`resolver`、`theme`，空格分隔，至少一个 |
| `@description` | 说明 |
| `@hosts` | 可访问域名（空格分隔；重定向逐跳校验；不写不能联网） |
| `@imageReferer` | 加载插件图片时带的 Referer |
| `@setting` / `@field` / `@option` | 插件级配置项 / 实例级配置项（仅 `source`）/ `select` 选项 |
| `@match` | `resolver` 必填，可解析地址的域名 |
| `@login` | 扫码登录配置项 |

支持多语言行（`@name:en`、`@description:en`、`@setting:en`、`@option:en`）。

### 3.3 四个扩展点

| 扩展点 | 导出对象 | 函数 | 用途 |
|---|---|---|---|
| `catalog` 媒体库 | `export const catalog` | `home()` / `list(id, page)` / `detail(id)` / `search(keyword, page)` / `related?(id)` | 首页区块、榜单、详情、搜索、相关推荐 |
| `source` 播放源 | `export const source` | `search` / `detail` / `validate?` / `resolve?` / `browse?` | 按片名匹配播放源、线路与选集、解析直链、片库浏览 |
| `resolver` 网页解析 | `export const resolver` | `resolve` | 把网页播放页换成媒体地址与请求头 |
| `theme` 主题 | `export const theme` | `get()` | 返回 `{ appearance, colors, shape, glass }` 覆盖主题 token |

插件级配置项的测试连接是顶层导出的 `validate()`。

### 3.4 沙箱与宿主能力

插件运行在 QuickJS 沙箱（独立线程池、每次调用全新 `AsyncContext`，模块顶层每次重跑），可用全局对象：

- `http`（`get` / `request`，受 `@hosts` 限制、逐跳重定向校验、支持缓存）
- `html`（CSS 选择器解析）、`util`（编码/哈希/JSON/XML/URL/sleep）
- `crypto`（AES/DES/3DES/RSA/随机数/编码转换）
- `storage`（按插件隔离的持久化 KV，256 KB）、`cache`（带有效期内存缓存）
- `console`、`config`（冻结的配置项）、`media`（片名识别/分类/字幕配对）

**插件不画界面**：只返回数据与描述，界面由应用内置组件渲染（`catalog` 的 `Section[]` 有 `hero`/`posters`/`backdrops`/`row1`/`row2`/`row3`/`row4`/`list`/`live`/`tiles`/`people`/`images`/`facts`/`text` 等 layout）。

### 3.5 插件 SDK 与调试

- `plugin-sdk/` 是独立的 npm 包（`ntvp` CLI）：提供脚手架、TypeScript 打包、类型检查（`ntv-plugin.d.ts`）、真沙箱测试、开发服务；模板在 `plugin-sdk/templates/`，示例在 `plugin-sdk/examples/quark/`。
- 命令行运行器：`cargo run --manifest-path ext/ntv-native/Cargo.toml --features cli --bin ntv-plugin -- <插件.js> <调用> [参数...]`。
- 插件类型检查：`node tools/check-plugins.mjs`（检查内置插件与示例）。
- 新增内置插件：在 `ext/ntv-native/plugins/` 加 JS 文件，在 `ext/ntv-native/src/application/builtins.rs` 的 `SCRIPTS` 登记，并补对应测试。
- 扩展点/宿主能力改动：`ext/ntv-native/src/domain/plugin.rs`（`Capability` 与清单解析）→ `ext/ntv-native/src/application/*.rs`（调用与返回值整理）→ `ext/ntv-native/src/infrastructure/script/host/`（宿主能力）→ 同步 `plugin-sdk/ntv-plugin.d.ts`、`tools/check-plugins.mjs`。按约定**只新增可选能力时不升 `@api`**，改动既有语义才升版本。

### 3.6 在应用内安装远程插件（插件仓库）与动态首页

骨架恢复的远程/动态插件链路（无需改应用或重新打包）：

1. **插件仓库**：用户在「插件」Tab 添加仓库地址（`index.json`，目录地址会自动补 `/index.json`）。格式即 `plugin-sdk/src/commands/publish.mjs` 写出的 `INDEX_FORMAT = 2`：
   ```json
   {
     "ntvPluginIndex": 2,
     "name": "仓库名",
     "description": "可选",
     "plugins": [
       { "url": "foo.js", "name": "插件名", "name:en": "Name", "description": "说明", "provides": ["catalog"] }
     ]
   }
   ```
   读取规则在 `src/core/lib/plugin-index.ts`（`INDEX_FORMAT` / `CAPABILITIES` 被 `plugin-sdk/test/{mirrors,publish}.test.mjs` 镜像校验）；`url` 相对仓库地址解析；缺少地址/名称/已知扩展点的条目跳过；格式过新/过旧/缺 name/缺 plugins 分别给出 `plugins.index.*` 提示。下载大小上限 `MAX_SIZE = 512 * 1024`（脚本）、`MAX_INDEX_SIZE = 1MB`（index）。
2. **安装/删除**：点仓库条目的「下载并添加」→ 下载脚本 → 用原生 `Plugins.manifest(source, language)` 校验并从清单读 `@hosts`/`@provides`/`@version` → 系统确认框展示 `plugins.access` 文案（版本、能力、可访问域名）→ 确认后把脚本正文存入 `ntv.plugins.v1`（`core/plugins/store.ts`，`persisted()`）。id 与内置插件/已装插件冲突时给出对应提示。删除远程插件时同时清理配置并调用 `Plugins.clearStorage(id)`。
3. **插件级配置**：`@setting` 字段（text/secret/url/select/bool）显示在插件卡片里，直接持久化到 `ntv.plugin-configs.v1`；调用插件时作为 `PluginRef.config` 传入。
4. **首页来源**：`ntv.plugin-home-catalog.v1` 记录所选 `catalog` 插件 id；默认 `douban`，其次第一个可用的 `catalog` 插件。必填配置未填时首页显示「需要配置」并引导到插件页。
5. **动态首页**：`HomePage` 用 `resource` 调 `Catalog.home(PluginRef)`（带取消票据，AbortSignal 触发 `Plugins.cancel`），拿到的 `Section[]` 交给 `src/components/SectionView.tsx` 按 `layout` 渲染版式：`hero` / `posters` / `backdrops` / `row1` / `row2` / `row3` / `row4` / `list` / `live` / `tiles` / `people` / `images` / `facts` / `text`；空行自动跳过。行内的「查看全部」/ 分类 tile 走 `nav.openCatalogList(...)` 打开 `CatalogListPage`，用 `Catalog.list(plugin, listId, page)` 分页并支持「加载更多」。
6. **尚未恢复**：媒体详情页（`Catalog.detail`）、搜索、播放源（`Sources.*`）、网页解析与主题插件页面不在本次范围内；远程插件目前按 id 去重、不做版本升级（后续可补）。

---

## 4. 如何构建

### 4.1 环境要求

| 工具 | 版本/说明 |
|---|---|
| nsh CLI | 严格 **0.11.0**（`curl -fsSL https://nsh.dev/install.sh \| NSH_VERSION=v0.11.0 sh`，再按平台 `nsh component add <android\|ios\|web>`） |
| Rust | 由 `rust-toolchain.toml` 锁定（rustup 自动安装） |
| Node | 22+（`tools/*.mjs` 脚本；应用本身无 npm 依赖） |
| Android 构建 | Android SDK（`platforms;android-36`、`build-tools;36.0.0`、`platform-tools`、`ndk;27.1.12297006`）、JDK 17 |
| iOS 构建 | macOS + Xcode（iOS 15+，模拟器运行需 iOS simulator runtime） |
| macOS 构建 | macOS 14+ + Xcode 命令行工具 |
| Linux 构建 | Ubuntu 24.04+，`libgtk-4-dev`、`libwebkitgtk-6.0-dev`、`clang`、`libclang-dev` |
| Windows 构建 | MSVC 生成工具（VS 2022 C++）、WebView2 运行时、Inno Setup 6.6+（仅本地打安装包） |
| libclang | QuickJS bindgen 需要（Linux `libclang-dev` / macOS Xcode CLT / Windows LLVM） |
| libmpv | 仅更换/自编 LGPL `libmpv` 时需要（Android AAR 或 Windows DLL 管线） |

### 4.2 常用命令

```sh
node tools/rust-lock.mjs                # 刚 clone 或删了 .nsh/ 后：按 Cargo.lock 同步 Rust 依赖
nsh check                               # cargo check + tsc（导出 TSX 类型到 .nsh/types）
nsh build                               # 打 JS bundle
nsh test                                # 各 crate 的 cargo test + *.test.tsx 无头测试
node tools/locales.mjs                  # 校验 locales/ 中英完整性与参数一致
node tools/check-plugins.mjs            # 插件类型检查（需先跑过 nsh check）
(cd plugin-sdk && npm ci && npm test)   # 插件 SDK 测试
nsh package --target android --run      # Android 调试签名打包、安装、启动
nsh package --target ios-simulator --run# iOS 模拟器打包并启动
nsh package --target macos --run        # macOS 本地打包并启动
nsh package --target linux --run        # Linux 本地打包并启动
node tools/mpv-windows/fetch.mjs        # Windows：拉取已审计的 LGPL libmpv-2.dll
nsh run                                 # Windows：启动桌面开发宿主（支持热更新）
nsh package --target windows            # Windows：打桌面运行器与 bundle
```

### 4.3 各平台打包

| 平台 | 命令 | 产物 |
|---|---|---|
| Android | `node tools/release-android.mjs`（`--abi arm64-v8a` 指定 ABI，`--install` 覆盖安装） | `build/NTV-<版本>-<abi>.apk`（arm64-v8a / armeabi-v7a / x86_64）、`update.json`、`SHA256SUMS` |
| iOS | `node tools/release-ios.mjs --simulator-only` 或 `--sign "<identity>" --profile <file>` | `build/NTV-<版本>-ios-simulator.zip`；签名时 `build/NTV-<版本>-ios.ipa`（未签名时 `-ios-unsigned.zip`） |
| macOS | `nsh package --target macos --out .nsh/release/macos`（可加 `--sign -` 或 `--sign "<identity>"`），再 `tar -czf` 打包 `.app` | `NTV-<版本>-macos.tar.gz` |
| Linux | `nsh package --target linux --out .nsh/release/linux`（可加 `--format appimage\|deb\|rpm`） | `.tar.gz`（或 `AppImage`/`.deb`/`.rpm`） |
| Windows | `node tools/release-windows.mjs --installer`（或 `--no-installer`） | `build/NTV-<版本>-windows-x86_64.zip`、`-setup.exe`、`latest.json`、`SHA256SUMS` |

说明：

- Android 需要发布密钥 `keys/ntv-release.p12`（密码取 `NSH_KEYSTORE_PASSWORD` 或 `keys/ntv-release.password`）与 `NSH_RUNTIME`（`tools/nsh-runtime.mjs` 生成的补丁运行时）；脚本会核对 `Cargo.lock`、重编 Java 胶水、重新生成第三方声明。
- Windows 需要 `libmpv-2.dll`（`tools/mpv-windows/fetch.mjs` 拉取并审计 LGPL）；`nsh.json` 的 `updater.publicKey` 已移除，不强制签名 `latest.json`。
- iOS 需要 macOS + Xcode；未签名时只能产出模拟器 `.app` 或未签名 `.app`（无法装真机）。
- LGPL `libmpv`：Android AAR 在 `ext/ntv-player/android/mpv/`（`pack-aar.mjs` / `build.mjs`）；Windows DLL 在 `tools/mpv-windows/`（`build.mjs` / `fetch.mjs` / `audit.mjs`）。

### 4.4 本地验证说明

当前环境若未安装 `nsh` CLI，可先做静态检查：

- `node tools/locales.mjs`（文案完整性）
- 相对 import 解析检查、`src/components/ui/index.ts` 导出覆盖检查
- Rust crate 可单独 `cargo check`（`ext/*`）

`nsh check` / `nsh build` / `nsh test` 与平台打包需要在安装 nsh 0.11.0 及对应 SDK/JDK 的环境执行。

---

## 5. 当前流水线情况

仓库包含两份 GitHub Actions 工作流（`.github/workflows/`）：

| 工作流 | 触发 | 内容 |
|---|---|---|
| `ci.yml`（CI） | `push` 到 `feature/tv`、`pull_request`、`workflow_dispatch` | `rust`：`cargo fmt --check`、`cargo clippy --all-targets -- -D warnings`（4 个 `ext/*` crate）、`ntv-i18n`/`ntv-torrent` 测试；`app`：`tools/locales.mjs`、`nsh check`、`nsh build`、`nsh test`、`tools/rust-lock.mjs --check`、`tools/check-plugins.mjs`；`sdk`：构建 `ntv-plugin`、`npm ci`、Node/Bun 两套 SDK 测试 |
| `release.yml`（Release） | `push` tag `v*` 或 `workflow_dispatch` | 并行构建 Android（按 ABI 分别上传 `android-arm64-v8a` / `android-armeabi-v7a` / `android-x86_64` 三个 artifact，另有 `android-metadata` 存放 `update.json` 与 `SHA256SUMS`）、`ios`（模拟器 zip，配置签名 secret 时出 `.ipa`）、`macos`（`.app` tar.gz）、`linux`（`.tar.gz`）、`windows`（便携 zip + Inno Setup 安装包 + `latest.json`）；Windows 产物拆成 `windows-portable` 与 `windows-installer` 两个 artifact（见 5.1）；打 tag 时由 `draft` 任务汇总产物与合并 `SHA256SUMS` 并创建草稿 Release |

### 5.1 如何触发

**自动触发**：

- `ci.yml`：push 到 `feature/tv`、任意 PR；也可在 Actions 页面手动 Run workflow。
- `release.yml`：push 形如 `v1.3.0` 的 tag（需与 `nsh.json` 的 `version` 一致，且 `build` 大于上一个 tag），会构建全部 5 个平台并创建草稿 Release：

  ```sh
  git tag v1.3.0
  git push origin v1.3.0
  ```

**手动触发（可按平台选择）**：仓库 Actions → Release → Run workflow：

- `platforms`：要构建的平台，逗号分隔，**默认 `windows,android`**（只构建 Windows + Android）；可填任意组合：
  - 只构建 Windows：填 `windows`
  - 只构建 Android：填 `android`
  - 只构建 Linux：填 `linux`
  - 全部 5 个平台：填 `all`（等同 `android,ios,macos,linux,windows`）
- `mpv_windows_url`：可选，仅 Windows 构建用。Windows 打包需要 LGPL 的 `libmpv-2.dll`，默认由 `tools/mpv-windows/fetch.mjs` 从本仓库的 `mpv-windows` prerelease（没有则回退到上游 `Ackites/NTV`）下载 `ntv-libmpv-windows-x86_64.zip`；如果默认下载源不可用或想固定版本，可填一个 HTTPS 地址（`.zip`，内含 `libmpv-2.dll`；或直接是裸 `.dll`），脚本会下载并做 PE/LGPL 审计。留空走默认。
- 手动触发的产物在各平台对应的 artifact 里，**不会创建 GitHub Release**；`draft` 任务只在 push tag 时运行：
  - `android-arm64-v8a` / `android-armeabi-v7a` / `android-x86_64`：每个 artifact 只包含对应 ABI 的一个 APK；`android-metadata`：`update.json`、`SHA256SUMS`；
  - `ios` / `macos` / `linux`：对应平台的全部产物；
  - `windows-portable`：`NTV-<版本>-windows-x86_64.zip`（约 44.5 MB）、`latest.json`、`SHA256SUMS`（以及存在时的签名/说明）；
  - `windows-installer`：`NTV-<版本>-windows-x86_64-setup.exe`（约 32.5 MB）。
  - 两个 Windows 包不再打进同一个 artifact：它们本身已是压缩包，合并上传会得到一个约 76 MB 的混合 zip，按需单独下载即可。

也可以不用网页触发：

```sh
# gh CLI
gh workflow run release.yml --ref feature/tv -f platforms=windows

# GitHub API
curl -X POST \
  -H "Authorization: Bearer <GITHUB_TOKEN>" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/sixinyiyu/tv/actions/workflows/release.yml/dispatches \
  -d '{"ref":"feature/tv","inputs":{"platforms":"windows"}}'
```

签名相关配置（在仓库 Settings → Environments → `release` 中设置）：

- `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`（Android 签名必需：push tag 时缺失会直接失败；手动 dispatch 缺失会退化为 debug 签名 APK 并打印 warning）
- `IOS_SIGN_IDENTITY`、`IOS_PROVISIONING_PROFILE_BASE64`（iOS 真机 `.ipa`，未配置则只出模拟器包）
- `MACOS_SIGN_IDENTITY`（macOS 签名，未配置时用 ad-hoc 签名 `--sign -`）
- `NSH_UPDATER_KEY`（Windows `latest.json.sig`，当前 `nsh.json` 未配置 `updater.publicKey`，可不设）

注意：`tools/release-*.mjs`、`tools/licenses.mjs`、`tools/nsh-runtime.mjs` 中硬编码了 `ext/ntv-player/...` 等路径与 crate 名，接入或调整流水线时保持 `ext/` 路径不变，或同步修改这些脚本。

---

## 6. 与原项目的关系

- 本仓库由原 NTV 的 `feature/tv` 分支精简而来：保留 nsh 根约定、`src/{router.ts,layouts,pages,components(含 ui),core}` 骨架、`ext/` 原生扩展、`plugin-sdk/`、`tools/`、`locales/`、`assets/` 与最小测试。
- 原项目的业务页面（首页/详情/播放/片库/插件管理/Stremio/下载/备份等）、文档（`docs/`、`docs_zh/`）与 CI 流水线不在本骨架中。
- 许可证：Apache License 2.0（见 `LICENSE`）。
