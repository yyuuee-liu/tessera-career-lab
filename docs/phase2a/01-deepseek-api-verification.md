# DeepSeek API 核验（Phase 2A）

> 核验日期：2026-11-11  
> 官方文档：[First API Call](https://api-docs.deepseek.com/) · [JSON Output](https://api-docs.deepseek.com/guides/json_mode) · [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion)

## 1. 结论

Phase 2A 给定的配置与官方文档一致，**无需偏离**：

| 项 | 官方文档 | 本实现 |
|---|---|---|
| Base URL | `https://api.deepseek.com` | 相同，可被 env 覆盖 |
| Endpoint | `POST /chat/completions` | 相同 |
| 默认模型 | `deepseek-flash` | 默认 `deepseek-flash` |
| 备用模型 | `deepseek-v4-pro` | `DEEPSEEK_FALLBACK_MODEL` 可配置 |
| 非流式 | `stream: false` | 显式设置 |
| 非思考模式 | `thinking: { type: "disabled" }` | 显式设置 |
| JSON Output | `response_format: { type: "json_object" }` | 显式设置 |
| 最大输出 | `max_tokens` 1–393216 | 默认 4096，可配 |
| 温度 | `temperature` 0–2 | 默认 0.3，可配 |

## 2. 官方文档中的关键约束

- JSON Output 要求：
  1. `response_format = { type: "json_object" }`；
  2. system/user prompt 含 “json” 字样，并给出 JSON 示例；
  3. 合理设置 `max_tokens`，避免截断。
- 官方明确警告：若模型输出无法识别为 JSON，API 会把非 JSON 内容替换为空格，`content` 可能只有空白。实现将其映射为 `LLM_EMPTY_CONTENT`，不当作成功。
- `thinking` 对象显式设置 `type: disabled`；不依赖 `reasoning_effort` 默认值。
- 非思考模式下 `deepseek-flash` 的 `top_p` 固定为 1.0，传入值会被忽略；因此本实现不设置 `top_p`。
- `frequency_penalty` / `presence_penalty` 已弃用，不发送。
- 官方模型列表包含 `deepseek-flash`、`deepseek-v4-pro`；`deepseek-flash` 当前由 DeepSeek-V4.1-Flash-1017 提供。

## 3. 本实现的请求体

```json
{
  "model": "deepseek-flash",
  "messages": [
    { "role": "system", "content": "... required json contract ..." },
    { "role": "user", "content": "... task + data context ..." }
  ],
  "stream": false,
  "thinking": { "type": "disabled" },
  "response_format": { "type": "json_object" },
  "max_tokens": 4096,
  "temperature": 0.3
}
```

## 4. 真实 Live 验证

本机通过 Git 忽略的 `.env` 配置了真实 Key；`liveConfigured=true`。已验证：

| 项 | 结果 |
|---|---|
| 真实调用 | `2026-11-12`，`deepseek-flash`，HTTP 200 |
| Smoke 延迟 | 8298 ms |
| Smoke usage | prompt 2059 / completion 2631 / total 4690 |
| Smoke 结构 | `viewType=profile`，50 components，`src-mock-phase1` |
| E2E Live 延迟 | 16944 ms（UI）/ 11962 ms（direct） |
| E2E Live usage | 11098 / 8703 tokens |
| 修复 | 1 次（E2E 的两个 Live 调用）；Smoke 0 次 |
| Key 边界 | 未进入响应、日志、截图或前端 build；`.env` 未 Git 跟踪 |

参数与请求体已由测试断言（URL、Bearer、模型、`thinking=disabled`、`json_object`、`max_tokens`、`temperature`）。真实响应样例（脱敏）保存在 `evidence/phase2a-live.json` 的 `response.draft`，不含 Key。
