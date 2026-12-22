# NTV 精简骨架（NSH）

基于 [Native Shell（NSH）](https://github.com/longbridge/nsh) **0.10.0**（TSX + nshm Rust，mixed 模式）的精简应用骨架：保留最小可运行的布局、页面、组件、设计系统、核心基础设施、原生扩展与示例页面，用于后续按页面/模块扩展。

> 本仓库为精简骨架分支：原项目的大量业务页面、组件、文档与 CI 流水线已移除，仅保留骨架代码、`ext/` 原生扩展、`plugin-sdk/`、`tools/`、`locales/`、`assets/` 等运行与构建所需内容。

---

## 1. 骨架结构

```
.
├── App.tsx                     # 应用入口（nsh 约定）：挂载 <Window> + 根 NavStack + 启动遮罩
├── nsh.json                    # 应用清单：包名 com.ntv.app、版本、图标、Rust 扩展、schemes/fileTypes、Android 选项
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
│   │   └── PhoneLayout.tsx     # 手机布局：底部 Tab（首页 / 设置）
│   ├── pages/                  # 业务页面（Page）：每个页面一个目录
│   │   ├── home/
│   │   │   ├── HomePage.tsx
│   │   │   ├── logic.ts        # 页面内纯逻辑/常量
│   │   │   └── home.test.tsx
│   │   └── settings/
│   │       └── SettingsPage.tsx
│   ├── components/             # 业务组件（Components）：跨页面复用的业务组件
│   │   ├── index.ts
│   │   └── SectionCard.tsx
│   ├── ui/                     # 设计系统 / 基础控件库：布局 token 与通用控件
│   │   ├── index.ts            # 统一导出入口
│   │   ├── layout.ts           # 形态（phone/tablet/desktop/tv）、边距、列数、宽屏判断
│   │   ├── spacing.ts          # 4pt 语义间距体系（SPACE/GAP/PAD/LAYOUT_SPACE）
│   │   ├── page.tsx            # Page / PageBody / PaneLevel / DesktopChrome
│   │   ├── button.tsx / surface.tsx / spinner.tsx / typography.tsx / icon.tsx
│   │   ├── glass.tsx           # 液态玻璃 / 毛玻璃材质
│   │   ├── interaction.tsx / motion.ts / pending.ts / selector.ts
│   │   ├── tab-layout.tsx      # 手机底部 Tab 布局与滑动胶囊
│   │   └── launch-cover.tsx    # 启动遮罩
│   └── core/                   # 跨模块基础设施（不依赖 pages/components/layouts/ui）
│       ├── i18n.ts             # t() / tn() / uiLanguage()
│       ├── lib/                # 纯逻辑：async / cache / error
│       ├── store/              # 持久化基座：persist.ts（persisted()）
│       └── prefs/              # 设备偏好：tv-mode.ts
├── ext/                        # Rust 原生扩展（nshm native modules）
│   ├── ntv-native/             # 插件运行时（QuickJS 沙箱）、Stremio、备份、片库索引文件
│   │   └── plugins/            # 内置 JS 插件：douban / tmdb / maccms / webdav / smb
│   ├── ntv-player/             # 统一 LGPL libmpv 播放器、媒体网关、投屏、下载、去广告
│   ├── ntv-torrent/            # 内置 librqbit P2P 引擎
│   ├── ntv-smb/                # 纯 Rust SMB2/3 客户端
│   └── ntv-i18n/               # Rust 侧文案
├── plugin-sdk/                 # 插件作者工具（独立 npm 包）：ntvp CLI、类型定义、模板、示例
├── tools/                      # 构建/发布/审计脚本（rust-lock、locales、check-plugins、release-*、mpv-windows 等）
├── tests/                      # 跨模块无头测试（tests/app.test.tsx）
└── src/README.md               # src 目录约定与依赖方向
```

### 目录职责速览

| 目录 | 职责 | 说明 |
|---|---|---|
| `src/router.ts` | 路由与导航 | `Route` 类型 + 根导航栈（`createNavStack`）+ `nav.push/pop/replace` |
| `src/layouts/` | **布局（Layout）** | 各设备形态（手机 / 平板 / 桌面 / TV）的**根页面结构**：Tab、侧栏、顶栏、内容区如何摆放。当前只有 `PhoneLayout`（底部 Tab：首页 / 设置）；新增平板/桌面/TV 时在此加 `TabletLayout` / `DesktopLayout` / `TvLayout`，按 `src/ui/layout.ts` 的 `formFactor()` 选用 |
| `src/pages/` | **业务页面（Pages）** | 每个页面一个目录（如 `pages/home/`、`pages/settings/`）：页面组件 + 页面内逻辑 + 测试。页面最外层必须是 `Page`（`NavStack` 要求） |
| `src/components/` | **业务组件（Components）** | 跨页面复用的业务组件（如 `SectionCard`）；页面内专用的组件可放页面目录下 |
| `src/ui/` | **设计系统 / 基础控件库** | 页面与组件只从这里取控件与布局 token：`layout.ts`（形态与边距）、`spacing.ts`（4pt 间距）、`page.tsx`（Page/PageBody）、`button.tsx`、`surface.tsx`、`icon.tsx`、`glass.tsx`、`tab-layout.tsx` 等；不含业务逻辑 |
| `src/core/` | 跨模块基础设施 | `i18n.ts`（文案）、`lib/`（纯逻辑：缓存/异步/错误）、`store/`（持久化基座 `persisted()`）、`prefs/`（设备本地偏好） |

### 依赖方向（单向）

- `App.tsx` / `src/router.ts` / `src/layouts/**` → `src/pages/**`、`src/components/**`、`src/ui/**`、`src/core/**`
- `src/pages/**` → 自身、`src/components/**`、`src/ui/**`、`src/core/**`
- `src/components/**` → `src/ui/**`、`src/core/**`（不依赖 `pages`、`layouts`）
- `src/core/**` → 不依赖 `pages`、`components`、`layouts`、`ui`
- `src/ui/**` → 不依赖 `pages`、`components`、`layouts`；只依赖 `src/core` 的纯函数与偏好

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

页面示例（`src/pages/home/HomePage.tsx`）：

```tsx
import { Scroll, Text, View } from "nsh";
import { SectionCard } from "../../components";
import { t } from "../../core/i18n";
import { GAP, PAD_X, TabBarSpacer } from "../../ui";
import { HOME_SECTIONS } from "./logic";

export function HomePage() {
  return (
    <Scroll class="flex-1">
      <View class={`flex-1 ${GAP.section} ${PAD_X.container} py-4`}>
        <Text class="text-[22px] font-bold text-foreground">{t("main.home")}</Text>
        <View class={`flex-col ${GAP.compact}`}>
          <Each of={HOME_SECTIONS} key={(section) => section.id}>
            {(section) => <SectionCard title={section().title} />}
          </Each>
        </View>
        <TabBarSpacer />
      </View>
    </Scroll>
  );
}
```

### 2.2 新增一个组件

- 跨页面复用的业务组件放 `src/components/`，并在 `src/components/index.ts` 导出；
- 仅单个页面使用的组件放在该页面目录下（如 `src/pages/<name>/components/`）；
- 组件只从 `src/ui` 取基础控件，不直接使用 `nsh/base` 控件，不硬编码颜色/圆角/字号。

```tsx
// src/components/SectionCard.tsx
import { Text, View } from "nsh";
import { Card, GAP, SectionHeader } from "../ui";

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
- 按 `src/ui/layout.ts` 的 `formFactor()` 选用对应布局（当前 `App.tsx` 直接渲染 `PhoneLayout`）。

### 2.4 编写要点

- **控件只从 `src/ui` 取**，不要直接用 `nsh/base` 控件或硬编码颜色/圆角/字号；颜色与圆角来自 `theme.json`（可被主题插件覆盖）。
- **文案用 `t()` / `tn()`**（`src/core/i18n.ts`），在渲染时调用而不是模块顶层缓存；新文案在 `locales/` 对应领域 JSON 中同时写 `en` 与 `zh`，改完运行 `node tools/locales.mjs` 校验。
- **列表用 `<Each>`、条件用 `<If>`**（nsh 内置全局组件），不要在 JSX 里直接 `.map`。
- **间距用 `GAP` / `PAD_X` / `PAD_Y` / `LAYOUT_SPACE`**，布局与形态适配从 `src/ui/layout.ts` 读取（`FORM`、`gutterX()`、`isTv()`、`posterColumns()` 等）。
- **导航**：通过 `src/router.ts` 的 `nav.push / pop / replace`；新增路由时在 `Route` 联合类型与布局/路由分发处登记。
- **状态**：用 `src/core/store/persist.ts` 的 `persisted(key, initial, parse)`，存储键带版本号（如 `ntv.xxx.v1`），结构变更换新键、不做迁移。
- **页面必须包在 `Page` 中**（`src/ui/page.tsx`），并作为 `NavStack` 路由渲染的最外层；根布局使用 `bar="none"`。

### 2.5 运行与调试

```sh
nsh check     # cargo check + tsc
nsh build     # 打 JS bundle（会报 tsc 看不到的问题：未知类名、View 裸文本）
nsh test      # 各 crate 的 cargo test + *.test.tsx 无头测试
nsh run       # Windows 桌面开发宿主（支持热更新）
```

---

## 3. 如何实现插件

NTV 的插件是**单个 JavaScript 文件**（ES 模块），在 `ext/ntv-native` 的 QuickJS 沙箱中执行，不需要改应用或重新打包。内置插件（`ext/ntv-native/plugins/`：`douban.js`、`tmdb.js`、`maccms.js`、`webdav.js`、`smb.js`）与第三方插件遵守同一份约定。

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
- `console`、`config`（冻结的配置项）、`smb`（列 SMB 目录）、`media`（片名识别/分类/字幕配对）

**插件不画界面**：只返回数据与描述，界面由应用内置组件渲染（`catalog` 的 `Section[]` 有 `hero`/`posters`/`backdrops`/`tiles`/`people`/`images`/`facts`/`text` 八种 layout）。

### 3.5 插件 SDK 与调试

- `plugin-sdk/` 是独立的 npm 包（`ntvp` CLI）：提供脚手架、TypeScript 打包、类型检查（`ntv-plugin.d.ts`）、真沙箱测试、开发服务；模板在 `plugin-sdk/templates/`，示例在 `plugin-sdk/examples/quark/`。
- 命令行运行器：`cargo run --manifest-path ext/ntv-native/Cargo.toml --features cli --bin ntv-plugin -- <插件.js> <调用> [参数...]`。
- 插件类型检查：`node tools/check-plugins.mjs`（检查内置插件与示例）。
- 新增内置插件：在 `ext/ntv-native/plugins/` 加 JS 文件，在 `ext/ntv-native/src/application/builtins.rs` 的 `SCRIPTS` 登记，并补对应测试。
- 扩展点/宿主能力改动：`ext/ntv-native/src/domain/plugin.rs`（`Capability` 与清单解析）→ `ext/ntv-native/src/application/*.rs`（调用与返回值整理）→ `ext/ntv-native/src/infrastructure/script/host/`（宿主能力）→ 同步 `plugin-sdk/ntv-plugin.d.ts`、`tools/check-plugins.mjs`。按约定**只新增可选能力时不升 `@api`**，改动既有语义才升版本。

---

## 4. 如何构建

### 4.1 环境要求

| 工具 | 版本/说明 |
|---|---|
| nsh CLI | 严格 **0.10.0**（`curl -fsSL https://nsh.dev/install.sh \| NSH_VERSION=v0.10.0 sh`，再 `nsh component add android`） |
| Rust | 由 `rust-toolchain.toml` 锁定（rustup 自动安装） |
| Node | 22+（`tools/*.mjs` 脚本；应用本身无 npm 依赖） |
| Android 构建 | Android SDK（`platforms;android-36`、`build-tools;36.0.0`、`platform-tools`、`ndk;27.1.12297006`）、JDK 17 |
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
node tools/mpv-windows/fetch.mjs        # Windows：拉取已审计的 LGPL libmpv-2.dll
nsh run                                 # Windows：启动桌面开发宿主（支持热更新）
nsh package --target windows            # Windows：打桌面运行器与 bundle
```

### 4.3 打包与发布脚本

- **Android**：`node tools/release-android.mjs`（`--abi arm64-v8a` 指定 ABI，`--install` 覆盖安装）——核对 `Cargo.lock`、重编 Java 胶水、使用打过补丁的 nsh 运行时（`NSH_RUNTIME`）、发布密钥（`keys/ntv-release.p12`）签名、生成 `update.json` 与 `SHA256SUMS` 到 `build/`。
- **Windows**：`node tools/release-windows.mjs --installer`（或 `--no-installer`）——核对 `Cargo.lock`、审计 LGPL `libmpv-2.dll`、`nsh package --target windows`、生成便携 zip 与 Inno Setup 安装程序、`latest.json` 与 `SHA256SUMS`。
- **LGPL libmpv**：Android AAR 在 `ext/ntv-player/android/mpv/`（`pack-aar.mjs` / `build.mjs`）；Windows DLL 在 `tools/mpv-windows/`（`build.mjs` / `fetch.mjs` / `audit.mjs`）。
- **nsh 运行时补丁**：`tools/nsh-patches/` 由 `tools/nsh-runtime.mjs` 打进 Android `classes.dex`，打包时通过 `NSH_RUNTIME` 注入。

### 4.4 本地验证说明

当前环境若未安装 `nsh` CLI，可先做静态检查：

- `node tools/locales.mjs`（文案完整性）
- 相对 import 解析检查、`src/ui/index.ts` 导出覆盖检查
- Rust crate 可单独 `cargo check`（`ext/*`）

`nsh check` / `nsh build` / `nsh test` 与平台打包需要在安装 nsh 0.10.0 及对应 SDK/JDK 的环境执行。

---

## 5. 当前流水线情况

**本骨架仓库当前不包含任何 CI/CD 流水线配置**（原 `.github/` 目录已整体移除，包括 `workflows/`、`ISSUE_TEMPLATE/`、`dependabot.yml`、`release.yml`、`scripts/`）：

- 没有自动触发的 `check / build / test` 流水线；
- 没有自动发布（Android APK / Windows 安装包 / 更新清单）工作流；
- 没有 Dependabot 自动依赖更新（也因此不会再自动产生 `dependabot/*` 分支）；
- 没有 Issue 模板。

如需恢复自动化，可参考原项目在 `.github/workflows/` 下的做法自行接入，建议至少包含：

1. **check 流水线**（push / PR）：`cargo fmt --check`、`cargo clippy --all-targets -- -D warnings`（各 `ext/*` crate）、`nsh check`、`nsh build`、`nsh test`、`node tools/locales.mjs`、`node tools/check-plugins.mjs`、`plugin-sdk` 测试。
2. **打包流水线**（tag 或手动触发）：`node tools/release-android.mjs`（需 Android SDK/JDK 与签名密钥）、`node tools/release-windows.mjs`（需 Windows + Inno Setup 6 与 `libmpv-2.dll`）。
3. **libmpv 构建流水线**（可选）：`ext/ntv-player/android/mpv/build.mjs` 与 `tools/mpv-windows/build.mjs`。

> 注意：`tools/release-*.mjs`、`tools/licenses.mjs`、`tools/nsh-runtime.mjs` 中硬编码了 `ext/ntv-player/...` 等路径与 crate 名，接入流水线时保持 `ext/` 路径不变，或同步修改这些脚本。

---

## 6. 与原项目的关系

- 本仓库由原 NTV 的 `feature/tv` 分支精简而来：保留 nsh 根约定、`src/{router.ts,layouts,pages,components,ui,core}` 骨架、`ext/` 原生扩展、`plugin-sdk/`、`tools/`、`locales/`、`assets/` 与最小测试。
- 原项目的业务页面（首页/详情/播放/片库/插件管理/Stremio/下载/备份等）、文档（`docs/`、`docs_zh/`）与 CI 流水线不在本骨架中。
- 许可证：Apache License 2.0（见 `LICENSE`）。
