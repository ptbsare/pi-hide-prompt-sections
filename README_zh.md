# pi-hide-prompt-sections

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![Pi Extension](https://img.shields.io/badge/Pi-Extension-green.svg)](https://pi.dev)

一个 [Pi Coding Agent](https://github.com/earendil-works/pi) 扩展：**按配置隐藏自动注入到系统提示词里的段**（默认 `<model>` 与 `<cwd>`），因为 Pi 本身没有提供开关。

[English Documentation](README.md)

---

## 要解决的问题

Pi 在构建系统提示词时，`buildSystemPromptSections()` 会无条件追加若干 XML 段，而**没有任何 settings 项、CLI 参数或环境变量**可以关掉它们：

```xml
<model>
You are powered by the model <id> (provider: <name>).
</model>
<cwd>
/绝对/工作/目录
</cwd>
```

这会带来三类麻烦：

- **泄露本机路径**。每次请求都会把绝对工作目录发给模型服务方；在沙箱、容器、CI 环境里可能暴露用户名、仓库结构或挂载点。
- **自定义系统提示词时无法收敛**。`SYSTEM.md` / `--system-prompt` 只替换前言段（preamble），`<model>` 和 `<cwd>` 仍会被追加，既冗余又可能与自己的指令冲突。
- **无法做模型无关化**。有些场景不希望模型被告知自己是谁（自我识别、评测基线、跨 provider 的提示词可移植性）。

既然官方没有开关，这个扩展就补上一个。

## 特性

- **段名可配置**：可以隐藏 `model`、`cwd`，也可以是 Pi 生成的任意其它段名，不是写死的一对。
- **不污染对话**：不会插入用户消息、不写会话历史，只在本次请求重写系统提示词。
- **无事可做时零操作**：段不存在（旧版本 Pi 或已被裁剪）时原样放行。
- **安全解析**：段名按 Pi 的标签规则校验，配置值无法注入正则。
- **覆盖所有加载扩展的场景**：TUI、RPC、以及 `load_extensions: true` 的子代理配置。

## 安装

```bash
pi install git:github.com/ptbsare/pi-hide-prompt-sections.git
```

或者临时试用一次：

```bash
pi -e git:github.com/ptbsare/pi-hide-prompt-sections.git
```

> `<model>` 段从 Pi `1.9.1` 开始才有；更早的版本只有 `<cwd>`，此时只会裁剪该段。

## 配置

默认隐藏 `model` 和 `cwd`，开箱即用，无需配置。

在 `~/.pi/agent/settings.json`（或项目级 `.pi/settings.json`）中调整：

```json
{
  "pi-hide-prompt-sections": {
    "sections": ["model", "cwd"]
  }
}
```

| 写法 | 效果 |
|---|---|
| 不写该键 | 隐藏 `["model", "cwd"]` |
| `{ "sections": ["cwd"] }` | 只隐藏 `<cwd>` |
| `"model"` 或 `["model"]` | 单个段名的简写 |
| `{ "enabled": false }` / `false` | 不隐藏任何段（关闭扩展） |

环境变量优先于 settings，方便容器或单次运行：

```bash
PI_HIDE_PROMPT_SECTIONS="model,cwd" pi
PI_HIDE_PROMPT_SECTIONS="none"     pi   # 关闭
```

设置 `PI_HIDE_PROMPT_SECTIONS_DEBUG=1` 可在每次裁剪时输出一行 stderr 日志。

## 工作原理

Pi 提供 `before_agent_start` 钩子，返回值可以替换本轮的系统提示词。扩展读取当前提示词，删掉配置的 `<tag>…</tag>` 块后返回，走的是 Pi 文档里的 "forced prompt" 路径。

两点需要知道：

1. **会话记录里仍会保留结构化段**。Pi 的设计是：强制提示词只投射到实际请求上，会话本身继续记录结构化 sections。所以不要用会话 JSONL 判断是否生效，要看模型实际收到的内容。
2. **提示词前缀稳定，缓存照常命中**，但强制替换会绕过 Pi 的按段增量更新。对于只在切换模型时才变化的提示词，这没有实际影响。

## 许可证

GPL-3.0-or-later，见 [LICENSE](LICENSE)。
