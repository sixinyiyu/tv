# src 目录约定

```
src/
├── router.ts       路由与导航：Route 类型 + 根导航栈 + nav.push/pop/replace
├── layouts/        布局（Layout）：各设备形态的根页面结构（PhoneLayout、TvLayout）
├── pages/          业务页面（Pages）：每个页面一个目录（页面组件 + 页面内逻辑 + 测试）
│   ├── home/       首页：按所选媒体库插件（catalog）动态渲染 Section
│   ├── plugins/    插件管理：首页来源、已装插件与配置、插件仓库与安装
│   ├── catalog/    媒体库插件列表页（catalog.list 分页）
│   └── settings/
├── components/     组件（Components）
│   ├── ui/         基础控件库 / 设计系统：layout.ts、spacing.ts、page.tsx、button.tsx、surface.tsx、icon.tsx、glass.tsx、tab-layout.tsx 等（页面只能从这里取控件）
│   └── *.tsx       业务组件：跨页面复用的组件（如 SectionCard、SectionView）
└── core/           跨模块基础设施：i18n.ts、lib/（纯逻辑，含插件仓库 index 解析与下载）、plugins/（插件注册表与持久化）、store/（持久化基座）、prefs/（设备偏好，含根 Tab）
```

## 目录职责

- `src/router.ts`：路由与导航，`Route` 类型、根导航栈、`nav.push / pop / replace`。
- `src/layouts/`：**布局（Layout）**。描述各设备形态（手机 / 平板 / 桌面 / TV）的根页面结构：Tab、侧栏、顶栏、内容区如何摆放；按 `src/components/ui/layout.ts` 的 `formFactor()` 选用对应布局（`App.tsx` 用 `<If when={isTv()}>` 选择 `TvLayout` 或 `PhoneLayout`）。
- `src/pages/`：**业务页面（Pages）**。每个页面一个目录（如 `pages/home/`）：页面组件、页面内逻辑、页面内测试；页面最外层必须是 `Page`。
- `src/components/`：**组件（Components）**，分两层：
  - `src/components/ui/`：**基础控件库 / 设计系统**（`layout.ts`、`spacing.ts`、`page.tsx`、`button.tsx`、`surface.tsx`、`icon.tsx`、`glass.tsx`、`tab-layout.tsx` 等）。页面与业务组件只从这里取基础控件与布局 token，不含业务逻辑，也不依赖 `pages`/`layouts`/业务组件。
  - `src/components/*.tsx`：**业务组件**（如 `SectionCard`），跨页面复用；仅单页使用的组件放页面目录下。
- `src/core/`：跨模块基础设施（i18n、纯逻辑、持久化基座、设备偏好），不依赖 `pages`、`components`、`layouts`。

## 依赖方向（单向）

- `App.tsx` / `src/router.ts` / `src/layouts/**` → `src/pages/**`、`src/components/**`、`src/core/**`
- `src/pages/**` → 自身、`src/components/**`（含 `ui/**`）、`src/core/**`
- `src/core/**` → 不得依赖 `pages`、`components`、`layouts`
- `src/components/ui/**` → 不得依赖 `pages`、`layouts`、业务组件；只依赖 `src/core` 的纯函数与偏好
- `src/components/**`（业务组件）→ `src/components/ui/**`、`src/core/**`；不依赖 `pages`、`layouts`

## 约定

- 根目录 `App.tsx`、`nsh.json`、`theme.json`、`locales/`、`tsconfig.json` 为 nsh 约定，保持原位。
- `ext/`（Rust extensions）、`plugin-sdk/`、`tools/` 路径保持不变（构建与发布脚本引用）。
- 测试文件使用 `*.test.tsx`（`nsh test` 自动发现），单元测试放在对应页面/目录内，跨模块流程测试放 `tests/`。
- 页面最外层必须是 `Page`（`NavStack` 要求）。
