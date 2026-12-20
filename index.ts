/**
 * pi-hide-prompt-sections
 *
 * 隐藏 Pi 自动注入到系统提示词里的 XML 段（默认 `<model>` 与 `<cwd>`）。
 *
 * 背景：
 * Pi 的 `buildSystemPromptSections()` 会无条件写入
 *   <model>You are powered by the model …</model>
 *   <cwd>/absolute/path/to/workdir</cwd>
 * 并没有提供关闭它们的 settings 开关。于是：
 * - 每次请求都会把本机绝对路径发给模型/第三方 API；
 * - 自己写 SYSTEM.md 时无法去掉这些段，造成冗余与提示词冲突；
 * - 需要模型不自我暴露模型身份时也无从关闭。
 *
 * 做法：
 * 在 `before_agent_start` 里读出当前系统提示词，按配置的标签名做正则裁剪，
 * 再作为整体 systemPrompt 返回（即 Pi 的 forceSystemPrompt 语义）。
 * 不写入会话历史、不产生额外用户消息。
 *
 * 配置（优先级从高到低）：
 * 1. 环境变量 `PI_HIDE_PROMPT_SECTIONS="model,cwd"`（空串或 `none` 表示不隐藏）
 * 2. settings.json `"pi-hide-prompt-sections": { "enabled": true, "sections": ["model","cwd"] }`
 * 3. 默认 `["model", "cwd"]`
 *
 * 调试：设置 `PI_HIDE_PROMPT_SECTIONS_DEBUG=1` 会在每次裁剪时输出一行日志到 stderr。
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/** 默认隐藏的段。 */
const DEFAULT_SECTIONS = ["model", "cwd"];

/** Pi 的段名规则，避免把用户配置拼进非法正则。 */
const SECTION_NAME = /^[a-z][a-z0-9_-]*$/;

const DEBUG = process.env.PI_HIDE_PROMPT_SECTIONS_DEBUG === "1";

interface SectionConfig {
  enabled?: boolean;
  sections?: unknown;
}

function sanitize(names: unknown): string[] {
  const list = Array.isArray(names)
    ? names
    : typeof names === "string"
      ? names.split(",")
      : [];
  const out: string[] = [];
  for (const raw of list) {
    if (typeof raw !== "string") continue;
    const name = raw.trim();
    if (SECTION_NAME.test(name) && !out.includes(name)) out.push(name);
  }
  return out;
}

/** 解析出本次运行要隐藏的段名列表。 */
function resolveSections(settings: Record<string, unknown> | undefined): string[] {
  const fromEnv = process.env.PI_HIDE_PROMPT_SECTIONS;
  if (fromEnv !== undefined) {
    const items = sanitize(fromEnv);
    return items.length === 0 || fromEnv.includes("none") ? [] : items;
  }

  const raw = settings?.["pi-hide-prompt-sections"];
  if (raw === undefined) return DEFAULT_SECTIONS;
  if (raw === false || raw === null) return [];
  if (typeof raw === "string" || Array.isArray(raw)) return sanitize(raw);
  if (typeof raw === "object") {
    const config = raw as SectionConfig;
    if (config.enabled === false) return [];
    if (config.sections !== undefined) return sanitize(config.sections);
  }
  return DEFAULT_SECTIONS;
}

/** 删除 `<name>…</name>` 段，容忍 CRLF 与段后再跟一个空行。 */
function stripSections(prompt: string, names: string[]): string {
  let text = prompt;
  for (const name of names) {
    text = text.replace(new RegExp(`<${name}>[\\s\\S]*?<\\/${name}>\\r?\\n?`, "g"), "");
  }
  return text;
}

export default function hidePromptSections(pi: ExtensionAPI) {
  pi.on("before_agent_start", async (event) => {
    if (!event.systemPrompt) return undefined;

    let settings: Record<string, unknown> | undefined;
    try {
      settings = pi.getSettings() as Record<string, unknown>;
    } catch {
      settings = undefined;
    }

    const names = resolveSections(settings);
    if (names.length === 0) return undefined;

    const stripped = stripSections(event.systemPrompt, names);
    if (stripped === event.systemPrompt) return undefined;

    if (DEBUG) {
      console.error(`[pi-hide-prompt-sections] hidden: ${names.join(", ")}`);
    }
    return { systemPrompt: stripped };
  });
}
