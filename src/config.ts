import * as vscode from 'vscode';
import { ExtensionConfig, IssueSeverity, RuleConfig } from './types';

const SECTION = 'aiCodeReviewer';
const API_KEY_SECRET = 'aiCodeReviewer.apiKey';

/**
 * 读取扩展配置
 */
export function getConfig(): ExtensionConfig {
  const cfg = vscode.workspace.getConfiguration(SECTION);
  return {
    provider: cfg.get<string>('provider', 'openai'),
    apiBaseUrl: cfg.get<string>('apiBaseUrl', 'https://api.openai.com/v1'),
    model: cfg.get<string>('model', 'gpt-4o-mini'),
    temperature: cfg.get<number>('temperature', 0.2),
    maxTokens: cfg.get<number>('maxTokens', 4096),
    reviewOnSave: cfg.get<boolean>('reviewOnSave', false),
    severityThreshold: cfg.get<IssueSeverity>('severityThreshold', 'info'),
    rules: cfg.get<RuleConfig>('rules', {
      security: true,
      performance: true,
      readability: true,
      maintainability: true,
      bestPractices: true,
      bugs: true
    }),
    excludeGlobs: cfg.get<string[]>('excludeGlobs', [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/*.min.js',
      '**/.git/**'
    ]),
    language: cfg.get<'zh-CN' | 'en-US'>('language', 'zh-CN')
  };
}

/** 读取 API Key（存在 SecretStorage） */
export async function getApiKey(context: vscode.ExtensionContext): Promise<string | undefined> {
  return context.secrets.get(API_KEY_SECRET);
}

/** 设置 API Key */
export async function setApiKey(context: vscode.ExtensionContext, key: string): Promise<void> {
  await context.secrets.store(API_KEY_SECRET, key);
}

/** 清除 API Key */
export async function clearApiKey(context: vscode.ExtensionContext): Promise<void> {
  await context.secrets.delete(API_KEY_SECRET);
}

/**
 * 交互式提示用户输入 API Key 并保存
 */
export async function promptApiKey(context: vscode.ExtensionContext): Promise<string | undefined> {
  const value = await vscode.window.showInputBox({
    prompt: '请输入 AI Code Reviewer 使用的 API Key',
    password: true,
    ignoreFocusOut: true,
    placeHolder: 'sk-...'
  });
  if (value && value.trim()) {
    await setApiKey(context, value.trim());
    vscode.window.showInformationMessage('AI Code Reviewer: API Key 已保存');
    return value.trim();
  }
  return undefined;
}

/** 严重级别数值化用于比较 */
export function severityRank(s: IssueSeverity): number {
  return s === 'error' ? 3 : s === 'warning' ? 2 : 1;
}
