# src 目录约定

```
src/
├── app/        应用装配
│   ├── router.ts     Route 类型 + 根导航栈 + nav.push/pop/replace
│   └── layouts/      各设备形态的根页面布局（PhoneLayout / 后续 TabletLayout / DesktopLayout / TvLayout）
├── ui/         设计系统与基础控件（页面与模块只从这里取控件，不直接用 nsh/base）
│                layout.ts（形态与边距）、spacing.ts（4pt 间距）、page.tsx（Page/PageBody）、
│                button.tsx、surface.tsx、icon.tsx、glass.tsx、tab-layout.tsx 等
├── core/       跨模块基础设施
│   ├── i18n.ts       文案 t()/tn()/uiLanguage()
│   ├── lib/          纯逻辑（async / cache / error）
│   ├── store/        持久化基座 persist.ts（persisted()）
│   └── prefs/        设备本地偏好（tv-mode.ts）
└── modules/    业务模块（按功能内聚：页面 + 组件 + 逻辑 + 状态 + 测试）
    ├── home/
    └── settings/
```

## 目录职责

- `src/app/layouts/`：**设备形态布局**。描述手机 / 平板 / 桌面 / TV 的根页面结构（Tab、侧栏、顶栏、内容区如何摆放），不是命令壳。按 `src/ui/layout.ts` 的 `formFactor()` 选用对应布局。
- `src/ui/`：**设计系统 / 基础控件库**。页面和模块只从这里取控件与布局 token，不含业务逻辑，也不依赖任何业务模块。
- `src/core/`：跨模块基础设施（i18n、纯逻辑、持久化基座、设备偏好），不依赖 `modules`、`app`、`ui`。
- `src/modules/`：业务模块，按功能内聚，模块内自带页面、逻辑、状态与测试。

## 依赖方向（单向）

- `App.tsx` / `src/app/**` → `src/modules/**`、`src/ui/**`、`src/core/**`
- `src/modules/<a>/**` → 自身、`src/ui/**`、`src/core/**`（禁止直接 import 其他模块内部文件，跨模块通过 `src/core` 或模块 `index.ts`）
- `src/core/**` → 不得依赖 `modules`、`app`、`ui`
- `src/ui/**` → 不得依赖 `modules`、`app`；只依赖 `src/core` 的纯函数与偏好

## 约定

- 根目录 `App.tsx`、`nsh.json`、`theme.json`、`locales/`、`tsconfig.json` 为 nsh 约定，保持原位。
- `ext/`（Rust extensions）、`plugin-sdk/`、`tools/` 路径保持不变（CI 与发布脚本引用）。
- 测试文件使用 `*.test.tsx`（`nsh test` 自动发现），单元测试放在对应模块/目录内，跨模块流程测试放 `tests/`。
- 页面最外层必须是 `Page`（`NavStack` 要求）。
