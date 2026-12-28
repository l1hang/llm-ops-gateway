# 🛡️ LLM Ops Gateway

> **企业级多模型 AI 网关、Token 成本治理与全链路可观测平台**  
> 对外统一暴露 OpenAI 兼容协议，对内聚合多模型主备容灾、虚拟 Key 预算硬熔断、全链路 Trace 瀑布流、Prompt 版本 A/B 评测与 PII 安全审计。

- 🌐 **在线免登录演示**：`https://gateway.l1hang.top`（支持 EdgeOne Pages 零运维部署，本机浏览器沙盒隔离）
- 📦 **规划与架构文档**：[PROJECT_PLAN.md](./docs/PROJECT_PLAN.md) · [UI_PROTOTYPES.md](./docs/UI_PROTOTYPES.md) · [QA_TEST_REPORT.md](./docs/QA_TEST_REPORT.md)

---

## 一、解决的核心工程痛点

1. **单点容灾脆弱**：上游模型突发 `429` 限流、`5xx` 异常或首字超时，网关通过有序 Fallback 路由链与三态熔断器（`CLOSED` / `OPEN` / `HALF_OPEN`）自动切换备用模型。
2. **成本黑盒与刷爆账单**：按部门签发脱敏虚拟 API Key，绑定模型白名单、RPM 滑动窗口限流与每日预算硬上限，超额即刻返回标准 `HTTP 429 budget_exceeded` 硬熔断，绝不放行上游计费请求。
3. **排障黑盒**：内置全链路 `Trace / Span` 瀑布流（Waterfall），将每次请求的 `auth.verify → guard.pii_scan → quota.check → cache.lookup → upstream → billing.commit` 拆解为毫秒级时间轴。
4. **Prompt 盲发回退**：内置 Prompt 版本库、LCS 逐行文本 Diff 与 20 条脱敏基准评测集，支持一键批量 A/B 对比、五维评分雷达图与一键回滚上线。
5. **敏感数据外泄与注入风险**：网关层统一扫描手机号、身份证号、电子邮箱、银行卡号、API Key 与 Prompt 注入特征，支持 `MASK` 自动脱敏放行或 `BLOCK` 硬阻断，并沉淀可导出 CSV/JSON 的合规审计台账。

---

## 二、核心架构：同核三态（`Shared Core`）

将网关核心逻辑抽离为零框架依赖的纯 TypeScript 包 `packages/gateway-core`，由一套代码和一套自动化回归单测同时驱动三种显式运行模式（严禁上游失败后静默伪造数据）：

| 运行模式 | 适用场景 | 核心机制 |
| :--- | :--- | :--- |
| **`SANDBOX DEMO`** | 打开链接免登录 3 秒体验 | 浏览器运行同源 `gateway-core` + `localStorage` 访客隔离 + 可控故障注入演练 + 快照导入导出 |
| **`BYOK LIVE`** | 在线接入自有真实模型 Key | 经 EdgeOne Pages 无状态代理 `/api/proxy/chat` 转发至受控厂商白名单（防 SSRF、不落盘 Key） |
| **`LOCAL GATEWAY`** | 业务系统 / SDK 本地真实接入 | `npm run gateway` 启动 `Hono` HTTP 服务（`localhost:8787`），兼容 `curl` 与 `openai` SDK 一行改 `baseURL` |

---

## 三、快速启动与本地网关接入

> 推荐使用 **Node.js `>= 20`**（CI 使用 Node 22）。

```bash
# 1. 安装依赖
npm install --no-audit --no-fund

# 2. 启动前端观测控制台（默认 http://localhost:5173）
npm run dev

# 3. （可选）新开终端启动本地 Hono 完整 HTTP 网关（默认 http://localhost:8787）
npm run gateway
```

### 使用标准 `curl` 调用本地统一网关

```bash
# 非流式调用（使用内置脱敏部门虚拟 Key）
curl -X POST http://localhost:8787/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-gw-demo-cs01a8f2" \
  -d '{
    "model": "smart-chat",
    "messages": [{"role": "user", "content": "请概述多模型网关的容灾价值"}]
  }'

# 流式 SSE 调用（stream: true）
curl -N -X POST http://localhost:8787/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-gw-demo-cs01a8f2" \
  -d '{
    "model": "smart-chat",
    "stream": true,
    "messages": [{"role": "user", "content": "测试 SSE 流式输出"}]
  }'
```

### 使用 Python / TypeScript `openai` SDK 一行接入

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:8787/v1",
    api_key="sk-gw-demo-cs01a8f2",  # 部门虚拟 Key
)

resp = client.chat.completions.create(
    model="smart-chat",
    messages=[{"role": "user", "content": "你好，测试统一网关"}],
)
print(resp.choices[0].message.content)
```

---

## 四、自动化测试与质量门禁

```bash
# 运行全部 19 项核心网关、Prompt 评测、SSRF 与 Hono HTTP 集成回归测试
npm run test:qa

# TypeScript 严格类型检查与生产构建
npm run typecheck
npm run build
```

---

> ☕ 如果这个多模型 AI 网关项目对你的工程实践有所启发，欢迎点颗 Star ⭐，也可以前往 **[🏮 赛博功德殿（LLM Ops Gateway 专属通道）](https://merit.l1hang.top/?from=llm-ops-gateway)** 随缘放灯敲木鱼，愿你线上永不 429、预算永不刷爆！

Crafted with ✨ by **我一枪不开** ([@l1hang](https://github.com/l1hang))
