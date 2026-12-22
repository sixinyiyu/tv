# src 目录约定

```
src/
├── router.ts       路由与导航：Route 类型 + 根导航栈 + nav.push/pop/replace
├── layouts/        布局（Layout）：各设备形态的根页面结构（PhoneLayout，后续 TabletLayout/DesktopLayout/TvLayout）
├── pages/          业务页面（Pages）：每个页面一个目录（页面组件 + 页面内逻辑 + 测试）
│   ├── home/
│   └── settings/
├── components/     业务组件（Components）：跨页面复用的业务组件（SectionCard 等）
├── ui/             设计系统 / 基础控件库：layout.ts、spacing.ts、page.tsx、button.tsx、surface.tsx、icon.tsx、glass.tsx、tab-layout.tsx 等
└── core/           跨模块基础设施：i18n.ts、lib/（纯逻辑）、store/（持久化基座）、prefs/（设备偏好）
```

## 目录职责

- `src/router.ts`：路由与导航，`Route` 类型、根导航栈、`nav.push / pop / replace`。
- `src/layouts/`：**布局（Layout）**。描述各设备形态（手机 / 平板 / 桌面 / TV）的根页面结构：Tab、侧栏、顶栏、内容区如何摆放；按 `src/ui/layout.ts` 的 `formFactor()` 选用对应布局。
- `src/pages/`：**业务页面（Pages）**。每个页面一个目录（如 `pages/home/`）：页面组件、页面内逻辑、页面内测试；页面最外层必须是 `Page`。
- `src/components/`：**业务组件（Components）**。跨页面复用的业务组件；仅单页使用的组件可放页面目录下。
- `src/ui/`：**设计系统 / 基础控件库**。页面和组件只从这里取控件与布局 token，不含业务逻辑，也不依赖业务模块。
- `src/core/`：跨模块基础设施（i18n、纯逻辑、持久化基座、设备偏好），不依赖 `pages`、`components`、`layouts`、`ui`。

## 依赖方向（单向）

- `App.tsx` / `src/router.ts` / `src/layouts/**` → `src/pages/**`、`src/components/**`、`src/ui/**`、`src/core/**`
- `src/pages/**` → 自身、`src/components/**`、`src/ui/**`、`src/core/**`
- `src/components/**` → `src/ui/**`、`src/core/**`（不依赖 `pages`、`layouts`）
- `src/core/**` → 不得依赖 `pages`、`components`、`layouts`、`ui`
- `src/ui/**` → 不得依赖 `pages`、`components`、`layouts`；只依赖 `src/core` 的纯函数与偏好

## 约定

- 根目录 `App.tsx`、`nsh.json`、`theme.json`、`locales/`、`tsconfig.json` 为 nsh 约定，保持原位。
- `ext/`（Rust extensions）、`plugin-sdk/`、`tools/` 路径保持不变（构建与发布脚本引用）。
- 测试文件使用 `*.test.tsx`（`nsh test` 自动发现），单元测试放在对应页面/目录内，跨模块流程测试放 `tests/`。
- 页面最外层必须是 `Page`（`NavStack` 要求）。
