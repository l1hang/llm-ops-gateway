# LLM Ops Gateway — 发版质量与测试报告（QA_TEST_REPORT）

> **测试版本**：`v0.1.0`  
> **测试日期**：`2026-12-28`  
> **测试结论**：✅ **通过全部 QA 门禁，具备公开仓库发布与 EdgeOne Pages 上线条件**

---

## 一、自动化回归测试汇总（`npm run test:qa`）

| 测试套件 | 用例数 | 结果 | 核心覆盖点 |
| :--- | :---: | :---: | :--- |
| `tests/gatewayCore.test.ts` | 9 | ✅ 9/9 通过 | OpenAI 兼容响应、401/403 虚拟 Key 与模型白名单、429 日预算硬熔断、RPM 滑窗限流与恢复、主备 Fallback 双 Attempt Span、熔断器 `CLOSED→OPEN→HALF_OPEN→CLOSED`、No Silent Fallback 全挂硬报错、`temperature=0` 精确缓存命中、PII 脱敏/阻断与零误杀 |
| `tests/promptEvalAndAudit.test.ts` | 5 | ✅ 5/5 通过 | LCS 逐行 Diff、20 题脱敏基准集 5 分类完整性、批量 A/B 评分与胜负统计、银行卡/API Key 等 6 类 PII 规则、CSV 导出防 Excel 公式注入转义 |
| `tests/proxyAndHonoGateway.test.ts` | 5 | ✅ 5/5 通过 | EdgeOne BYOK 代理 SSRF 域名白名单与内网/元数据 IP 拦截、Hono `/health` 与 `/v1/models`、非流式 `/v1/chat/completions` 与 401 鉴权、`stream: true` 标准 SSE 分片与 `[DONE]`、管理端点故障注入与 Fallback 切换 |
| **合计** | **19** | ✅ **19/19 通过** | **核心逻辑、HTTP 协议、安全边界全覆盖** |

---

## 二、构建、性能与兼容性检查

- **TypeScript 严格类型检查（`npm run typecheck`）**：`vue-tsc --noEmit` **0 错误**（覆盖前端、共享核心、EdgeOne Functions、Hono 服务端与测试文件）。
- **生产包构建（`npm run build`）**：Vite 6 静态构建零警告通过；ECharts 经 `echarts/core` 按需引入后由 `1,036 kB` 优化至 **`486 kB`（gzip `162 kB`）**。
- **零海外 CDN 与国内访问**：所有字体采用系统字体栈，图表与图标全部本地打包，`vite.config.ts` 已配置 `base: './'`，根目录无精确小版本号 `.nvmrc`。
- **移动端安全区适配**：`index.html` 已配置 `viewport-fit=cover`，顶栏与底部 6 宫格 Tabbar 均应用 `env(safe-area-inset-top/bottom)` 与 `100dvh`。

---

## 三、模拟用户实操走查与缺陷修复（桌面端 1440×900 + 手机竖屏 390×844）

已通过真实浏览器端到端走查全部 6 大模块、深浅主题、三态模式弹窗与移动端布局（0 个 `console.error`），并针对走查发现主动修复以下 **7 项 UX 与功能缺口**：
1. **虚拟 Key 一键复制与吊销**：签发成功横幅与表格每行均补齐「复制完整 Key」按钮（带反馈）及「删除/吊销」操作。
2. **精确缓存测试预设文案纠偏**：修正按钮文案为「填入精确缓存测试（填后连发 2 次）」，消除误解。
3. **移动端三态模式切换与快照管理**：在「接入配置」弹窗新增 `SANDBOX 沙盒` 页签，内置导出/导入 JSON 与一键重置数据，手机端顶栏实时展示当前模式徽标且可随时切回沙盒。
4. **手机端多部门图表 X 轴防遮挡**：`CostTrendChart` 改为 `interval: 0` + ≥5 部门自动 `18°` 倾角，确保 390px 竖屏所有部门柱子标签完整显示，且 `CNY (¥)` 纵坐标零裁切。
5. **侧边栏固定与防折行**：桌面端左侧边栏改为 `sticky h-[100dvh]` 防止长页滚出视口；修复移动端「去故障注入 →」「管理预算 →」及 Trace 部门名折行问题。
6. **表单数字输入可见标签**：补齐虚拟 Key 日预算（¥）、RPM 限流与 Prompt `Temperature` 可见标签，修复「收起新建」图标未切换问题。
7. **无障碍与文案规范**：补齐弹窗关闭按钮 `aria-label` 与本地网关 curl 示例标题规范化。

---

## 四、隐私安全与 CI/CD 推送前预检

- [x] **默认数据脱敏**：虚拟 Key（`sk-gw-demo-*`）、手机号（`13800138000` / `13900139000`）、身份证（`11010119900101001X`）、银行卡（`6222021234567890123`）、邮箱（`*@example.com`）均为标准测试占位符。
- [x] **零明文密钥泄露**：无任何真实 API Key 硬编码，敏感配置统一走 `.env.local`（`.gitignore` 屏蔽）或浏览器会话 BYOK。
- [x] **公开文档纯产品视角扫描**：全仓公开文档与源码不含暴露个人动机的表述，不引用私有目录。
- [x] **CI/CD 形态匹配**：`.github/workflows/deploy.yml` 使用 Node `22` 与 `npm install --no-audit --no-fund`，`push` 仅跑 `qa-and-build`，GitHub Pages 仅限 `workflow_dispatch` 手动触发。
