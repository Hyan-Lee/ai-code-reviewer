import * as vscode from 'vscode';
import { FileReviewResult, ReviewIssue } from './types';

/** 全局审查结果缓存（文件路径 -> 最近一次结果） */
export class ReviewStore {
  private readonly map = new Map<string, FileReviewResult>();
  private readonly emitter = new vscode.EventEmitter<void>();

  readonly onDidChange = this.emitter.event;

  set(filePath: string, result: FileReviewResult): void {
    this.map.set(filePath, result);
    this.emitter.fire();
  }

  get(filePath: string): FileReviewResult | undefined {
    return this.map.get(filePath);
  }

  delete(filePath: string): void {
    if (this.map.delete(filePath)) {
      this.emitter.fire();
    }
  }

  clear(): void {
    this.map.clear();
    this.emitter.fire();
  }

  entries(): FileReviewResult[] {
    return Array.from(this.map.values()).sort((a, b) => b.reviewedAt - a.reviewedAt);
  }

  aggregate(): {
    files: number;
    issues: number;
    errors: number;
    warnings: number;
    infos: number;
    avgScore?: number;
  } {
    const all: ReviewIssue[] = [];
    let scoreSum = 0;
    let scoreCount = 0;
    for (const r of this.map.values()) {
      all.push(...r.issues);
      if (typeof r.score === 'number') {
        scoreSum += r.score;
        scoreCount += 1;
      }
    }
    return {
      files: this.map.size,
      issues: all.length,
      errors: all.filter((i) => i.severity === 'error').length,
      warnings: all.filter((i) => i.severity === 'warning').length,
      infos: all.filter((i) => i.severity === 'info').length,
      avgScore: scoreCount ? Math.round(scoreSum / scoreCount) : undefined
    };
  }

  dispose(): void {
    this.emitter.dispose();
  }
}
