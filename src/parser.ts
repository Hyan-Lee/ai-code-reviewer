import { FileReviewResult, IssueCategory, IssueSeverity, ReviewIssue } from './types';

/**
 * 从 LLM 返回内容中提取 JSON。
 * 兼容模型偶尔在 JSON 外包裹 ```json ... ``` 或其他噪声的情况。
 */
export function extractJson(raw: string): any {
  const trimmed = raw.trim();

  // 直接尝试
  try {
    return JSON.parse(trimmed);
  } catch {
    /* ignore */
  }

  // 提取 ```json ... ```
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) {
    try {
      return JSON.parse(fence[1]);
    } catch {
      /* ignore */
    }
  }

  // 提取第一个 { 到最后一个 }
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first !== -1 && last > first) {
    const slice = trimmed.slice(first, last + 1);
    try {
      return JSON.parse(slice);
    } catch {
      /* ignore */
    }
  }

  throw new Error('无法解析 LLM 返回的 JSON 内容');
}

const VALID_SEVERITIES: IssueSeverity[] = ['info', 'warning', 'error'];
const VALID_CATEGORIES: IssueCategory[] = [
  'security',
  'performance',
  'readability',
  'maintainability',
  'bestPractices',
  'bugs'
];

/** 归一化并校验单条问题 */
function normalizeIssue(raw: any): ReviewIssue | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const line = Number(raw.line);
  if (!Number.isFinite(line) || line < 1) {
    return null;
  }
  const severity: IssueSeverity = VALID_SEVERITIES.includes(raw.severity)
    ? raw.severity
    : 'warning';
  const category: IssueCategory = VALID_CATEGORIES.includes(raw.category)
    ? raw.category
    : 'bestPractices';

  return {
    line: Math.floor(line),
    endLine: Number.isFinite(Number(raw.endLine)) ? Math.floor(Number(raw.endLine)) : undefined,
    column: Number.isFinite(Number(raw.column)) ? Math.floor(Number(raw.column)) : undefined,
    endColumn: Number.isFinite(Number(raw.endColumn))
      ? Math.floor(Number(raw.endColumn))
      : undefined,
    severity,
    category,
    title: String(raw.title ?? '未命名问题').slice(0, 200),
    message: String(raw.message ?? ''),
    suggestion: raw.suggestion ? String(raw.suggestion) : undefined,
    ruleId: raw.ruleId ? String(raw.ruleId) : undefined
  };
}

/**
 * 解析 LLM 完整响应为 FileReviewResult 的核心部分
 */
export function parseReviewResponse(
  raw: string,
  filePath: string,
  language: string,
  durationMs: number
): FileReviewResult {
  const json = extractJson(raw);
  const issues = Array.isArray(json.issues)
    ? (json.issues.map(normalizeIssue).filter(Boolean) as ReviewIssue[])
    : [];
  const score = Number.isFinite(Number(json.score))
    ? Math.max(0, Math.min(100, Math.floor(Number(json.score))))
    : undefined;

  return {
    filePath,
    language,
    reviewedAt: Date.now(),
    durationMs,
    issues,
    summary: typeof json.summary === 'string' ? json.summary : undefined,
    score
  };
}
