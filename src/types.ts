/**
 * 全局类型定义
 */

export type IssueSeverity = 'info' | 'warning' | 'error';

export type IssueCategory =
  | 'security'
  | 'performance'
  | 'readability'
  | 'maintainability'
  | 'bestPractices'
  | 'bugs';

/** 单个审查问题 */
export interface ReviewIssue {
  /** 起始行（1-based，来自模型输出） */
  line: number;
  /** 结束行（可选） */
  endLine?: number;
  /** 起始列（可选） */
  column?: number;
  /** 结束列（可选） */
  endColumn?: number;
  /** 严重级别 */
  severity: IssueSeverity;
  /** 问题类别 */
  category: IssueCategory;
  /** 简短标题 */
  title: string;
  /** 详细说明 */
  message: string;
  /** 建议修复代码（可选） */
  suggestion?: string;
  /** 相关规则/编号 */
  ruleId?: string;
}

/** 单个文件的审查结果 */
export interface FileReviewResult {
  filePath: string;
  language: string;
  reviewedAt: number;
  durationMs: number;
  issues: ReviewIssue[];
  /** 模型返回的整体总结 */
  summary?: string;
  /** 综合评分 0-100 */
  score?: number;
  /** 错误信息（若失败） */
  error?: string;
}

/** LLM 调用参数 */
export interface LLMRequestOptions {
  provider: string;
  apiBaseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  userPrompt: string;
  signal?: AbortSignal;
}

/** 审查规则开关 */
export interface RuleConfig {
  security: boolean;
  performance: boolean;
  readability: boolean;
  maintainability: boolean;
  bestPractices: boolean;
  bugs: boolean;
}

/** 扩展配置合集 */
export interface ExtensionConfig {
  provider: string;
  apiBaseUrl: string;
  model: string;
  temperature: number;
  maxTokens: number;
  reviewOnSave: boolean;
  severityThreshold: IssueSeverity;
  rules: RuleConfig;
  excludeGlobs: string[];
  language: 'zh-CN' | 'en-US';
}
