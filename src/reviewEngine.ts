import * as vscode from 'vscode';
import { ExtensionConfig, FileReviewResult } from './types';
import { LLMClient } from './llmClient';
import { buildSystemPrompt, buildUserPrompt } from './prompt';
import { parseReviewResponse } from './parser';
import { getApiKey, getConfig, promptApiKey } from './config';

/** 每个文件最大字符数，超过则截断以控制 token */
const MAX_CHARS = 20_000;

export interface ReviewInput {
  filePath: string;
  languageId: string;
  code: string;
  /** 选中片段的起始行（1-based），用于把行号还原到原文件坐标 */
  startLine?: number;
}

/**
 * 审查引擎：串联配置 → Prompt → LLM 调用 → 解析
 */
export class ReviewEngine {
  constructor(private context: vscode.ExtensionContext) {}

  /**
   * 审查一段代码
   */
  async review(input: ReviewInput, token?: vscode.CancellationToken): Promise<FileReviewResult> {
    const config = getConfig();
    const apiKey = await this.ensureApiKey();
    if (!apiKey) {
      throw new Error('未配置 API Key');
    }

    const code = truncate(input.code, MAX_CHARS);
    const startLine = input.startLine ?? 1;
    const systemPrompt = buildSystemPrompt(config.rules, config.language);
    const userPrompt = buildUserPrompt(input.filePath, input.languageId, code, startLine);

    const controller = new AbortController();
    const cancelSub = token?.onCancellationRequested(() => controller.abort());
    const startedAt = Date.now();

    try {
      const client = new LLMClient({
        provider: config.provider,
        apiBaseUrl: config.apiBaseUrl,
        apiKey,
        model: config.model,
        temperature: config.temperature,
        maxTokens: config.maxTokens,
        systemPrompt,
        userPrompt,
        signal: controller.signal
      });

      const raw = await client.chat();
      const result = parseReviewResponse(
        raw,
        input.filePath,
        input.languageId,
        Date.now() - startedAt
      );
      return result;
    } catch (err: any) {
      return {
        filePath: input.filePath,
        language: input.languageId,
        reviewedAt: Date.now(),
        durationMs: Date.now() - startedAt,
        issues: [],
        error: err?.message ?? String(err)
      };
    } finally {
      cancelSub?.dispose();
    }
  }

  /** 确保存在 API Key，否则提示输入 */
  private async ensureApiKey(): Promise<string | undefined> {
    let key = await getApiKey(this.context);
    if (!key) {
      const choice = await vscode.window.showWarningMessage(
        '尚未配置 AI Code Reviewer 的 API Key，是否现在配置？',
        '现在配置',
        '取消'
      );
      if (choice === '现在配置') {
        key = await promptApiKey(this.context);
      }
    }
    return key;
  }
}

function truncate(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  return text.slice(0, max) + `\n\n/* ...已截断，共 ${text.length} 字符 ... */`;
}

/** 简单的辅助：判断配置是否指定跳过文件 */
export function shouldSkip(uri: vscode.Uri, config: ExtensionConfig): boolean {
  const path = uri.fsPath.replace(/\\/g, '/');
  for (const g of config.excludeGlobs) {
    const pattern = globToRegex(g);
    if (pattern.test(path)) {
      return true;
    }
  }
  return false;
}

function globToRegex(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        re += '.*';
        i++;
        if (glob[i + 1] === '/') {
          i++;
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '.';
    } else if ('/.+^$|(){}[]\\'.includes(c)) {
      re += '\\' + c;
    } else {
      re += c;
    }
  }
  return new RegExp(re);
}
