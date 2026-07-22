import { RuleConfig } from './types';

/**
 * 根据用户配置构造 System Prompt
 */
export function buildSystemPrompt(rules: RuleConfig, language: 'zh-CN' | 'en-US'): string {
  const activeRules = Object.entries(rules)
    .filter(([, on]) => on)
    .map(([k]) => k)
    .join(', ');

  if (language === 'en-US') {
    return `You are a senior code reviewer. Analyze the provided source code and return findings strictly as JSON.

Focus areas: ${activeRules}.

Rules:
- Output MUST be a single valid JSON object, no markdown fences, no commentary.
- Line numbers are 1-based and refer to the provided source.
- Do not invent issues; if code is clean, return an empty "issues" array with a high score.

Schema:
{
  "summary": "short overall summary",
  "score": 0-100,
  "issues": [
    {
      "line": number,
      "endLine": number,
      "severity": "info" | "warning" | "error",
      "category": "security" | "performance" | "readability" | "maintainability" | "bestPractices" | "bugs",
      "title": "short title",
      "message": "detailed explanation",
      "suggestion": "optional fixed code snippet",
      "ruleId": "optional short id"
    }
  ]
}`;
  }

  return `你是一名资深代码审查专家。请分析给定的源代码，并严格以 JSON 格式返回审查结果。

关注维度：${activeRules}。

规则：
- 只输出一个合法的 JSON 对象，不要使用 markdown 代码块，不要包含任何解释性文字。
- 行号从 1 开始，指向所提供的源代码。
- 不要编造问题；若代码质量良好，请返回空的 issues 数组并给较高的分数。
- title 保持简短，message 说明详细原因和潜在影响，suggestion 给出可直接替换的修复代码片段（可选）。

JSON Schema：
{
  "summary": "整体总结",
  "score": 0-100 之间的整数,
  "issues": [
    {
      "line": 起始行号,
      "endLine": 结束行号,
      "severity": "info" | "warning" | "error",
      "category": "security" | "performance" | "readability" | "maintainability" | "bestPractices" | "bugs",
      "title": "简短标题",
      "message": "详细说明",
      "suggestion": "可选，修复建议代码",
      "ruleId": "可选，规则编号"
    }
  ]
}`;
}

/**
 * 构造 User Prompt：附带带行号的源代码
 */
export function buildUserPrompt(
  filePath: string,
  languageId: string,
  code: string,
  startLine = 1
): string {
  const numbered = code
    .split(/\r?\n/)
    .map((line, i) => `${String(i + startLine).padStart(4, ' ')} | ${line}`)
    .join('\n');

  return `文件：${filePath}
语言：${languageId}

源代码（左侧为行号，请以此行号为准）：
\`\`\`${languageId}
${numbered}
\`\`\`

请审查上述代码并按 Schema 返回 JSON。`;
}
