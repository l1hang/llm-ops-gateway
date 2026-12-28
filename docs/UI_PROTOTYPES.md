# LLM Ops Gateway — UI 视觉原型与设计规范（UI_PROTOTYPES）

> **定稿视觉方向**：云原生极夜观测风（Obsidian Control Plane）为主，内置瑞士精密白昼（Swiss Clean Console）浅色主题一键切换  
> **原型格式**：像素级对齐高保真 SVG 矢量原型（无损缩放，GitHub 原生渲染）  
> **更新时间**：`2026-12-26`

---

## 1. 设计系统核心 Token

| 维度 | 极夜观测主题（默认） | 瑞士精密白昼（一键切换） | 设计意图 |
| :--- | :--- | :--- | :--- |
| **画布底色** | `#0B0E14` | `#F6F8FB` | 长时间值守排障低眩光，白昼模式下账单/Diff 清晰锐利 |
| **卡片面板 / 描边** | `#111622` / `1px #1F2937` | `#FFFFFF` / `1px #E2E8F0` | 扁平克制的工程级层级，靠细描边而非厚重阴影区隔 |
| **主品牌强调色** | `#06B6D4`（电青） | `#0284C7`（湛蓝） | 路由连线、主操作按钮、激活态指示 |
| **健康 / 命中 / 成功** | `#10B981`（翠绿） | `#059669` | 上游健康、缓存命中、Fallback 接管成功 |
| **预警 / 降级 / 脱敏** | `#F59E0B`（琥珀） | `#D97706` | 预算达 80%、半开探测、PII 脱敏放行 |
| **熔断 / 拦截 / 报错** | `#F43F5E`（绯红） | `#E11D48` | 预算 429 熔断、上游断连、PII 硬阻断 |
| **字体策略** | 系统高质量中英文无衬线 + 等宽 `tabular-nums` | 同左 | **零海外 CDN 依赖**，保证国内与弱网环境首屏瞬开 |

---

## 2. 高保真视觉原型定稿

### 原型 1：桌面端「极夜观测风」主控制台

展示左侧导航栏、顶栏三态模式切换胶囊（`SANDBOX DEMO` / `BYOK LIVE` / `LOCAL GATEWAY`）、主题切换按钮、4 大核心 SLI 指标卡片（TTFT P95、日预算燃尽、请求成功率、Fallback 接管率）、多模型成本燃尽与延迟趋势图、上游熔断器状态卡与实时 Trace 列表。

![桌面端极夜观测风主控制台](./prototypes/01-desktop-control-plane.svg)

---

### 原型 2：Trace 瀑布流（Waterfall）抽屉与故障注入演练台

展示主路由 `deepseek-chat` 触发故障注入（`HTTP 429 Rate Limit`）后自动切至备用路由 `Qwen/Qwen2.5-72B-Instruct` 的全链路毫秒级时间轴拆分、熔断器状态机（`CLOSED` / `OPEN` / `HALF-OPEN`）以及 `budget_exceeded` 拦截反馈。

![Trace 瀑布流抽屉与故障注入演练台](./prototypes/02-trace-waterfall-and-fallback.svg)

---

### 原型 3：Prompt 版本 A/B 评测与移动端（iPhone 竖屏）适配

左侧展示 `v1` / `v2` Prompt 并排 Diff 与 20 题评测多维雷达图；右侧展示针对移动端与微信内置浏览器做 `env(safe-area-inset-top/bottom)` 与 `100dvh` 适配的竖屏观测卡片与快捷演练入口。

![Prompt 版本 A/B 评测与移动端竖屏适配](./prototypes/03-prompt-eval-and-mobile.svg)
