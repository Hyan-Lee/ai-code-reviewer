import * as vscode from 'vscode';
import { FileReviewResult, IssueSeverity, ReviewIssue } from './types';
import { severityRank } from './config';

const DIAG_SOURCE = 'AI Review';

/**
 * 诊断管理器：负责把审查结果映射为 VSCode Diagnostic 并展示在编辑器 / 问题面板。
 */
export class DiagnosticManager {
  private readonly collection: vscode.DiagnosticCollection;

  constructor() {
    this.collection = vscode.languages.createDiagnosticCollection('aiCodeReviewer');
  }

  dispose(): void {
    this.collection.dispose();
  }

  clear(uri?: vscode.Uri): void {
    if (uri) {
      this.collection.delete(uri);
    } else {
      this.collection.clear();
    }
  }

  /** 应用一个文件的审查结果 */
  apply(uri: vscode.Uri, result: FileReviewResult, threshold: IssueSeverity): void {
    const document = vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString());
    const diagnostics: vscode.Diagnostic[] = [];

    for (const issue of result.issues) {
      if (severityRank(issue.severity) < severityRank(threshold)) {
        continue;
      }
      diagnostics.push(this.toDiagnostic(issue, document));
    }

    this.collection.set(uri, diagnostics);
  }

  private toDiagnostic(
    issue: ReviewIssue,
    document?: vscode.TextDocument
  ): vscode.Diagnostic {
    const lineIdx = Math.max(0, issue.line - 1);
    const endLineIdx = Math.max(lineIdx, (issue.endLine ?? issue.line) - 1);

    let range: vscode.Range;
    if (document) {
      const maxLine = document.lineCount - 1;
      const safeStart = Math.min(lineIdx, maxLine);
      const safeEnd = Math.min(endLineIdx, maxLine);
      const startLine = document.lineAt(safeStart);
      const endLine = document.lineAt(safeEnd);
      const startCol = issue.column ? Math.max(0, issue.column - 1) : startLine.firstNonWhitespaceCharacterIndex;
      const endCol = issue.endColumn ? Math.max(0, issue.endColumn - 1) : endLine.range.end.character;
      range = new vscode.Range(safeStart, startCol, safeEnd, endCol);
    } else {
      range = new vscode.Range(lineIdx, 0, endLineIdx, Number.MAX_SAFE_INTEGER);
    }

    const diag = new vscode.Diagnostic(
      range,
      `[${issue.category}] ${issue.title}\n${issue.message}`,
      severityToVscode(issue.severity)
    );
    diag.source = DIAG_SOURCE;
    if (issue.ruleId) {
      diag.code = issue.ruleId;
    }
    return diag;
  }
}

function severityToVscode(s: IssueSeverity): vscode.DiagnosticSeverity {
  switch (s) {
    case 'error':
      return vscode.DiagnosticSeverity.Error;
    case 'warning':
      return vscode.DiagnosticSeverity.Warning;
    default:
      return vscode.DiagnosticSeverity.Information;
  }
}
