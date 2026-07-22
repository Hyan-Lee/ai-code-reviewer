import * as vscode from 'vscode';
import { ReviewStore } from './reviewStore';
import { FileReviewResult, IssueSeverity } from './types';

/**
 * 质量报告 Webview：展示所有审查文件的汇总
 */
export class ReportPanel {
  private static current: ReportPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private disposables: vscode.Disposable[] = [];

  static show(context: vscode.ExtensionContext, store: ReviewStore): void {
    const column = vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One;
    if (ReportPanel.current) {
      ReportPanel.current.panel.reveal(column);
      ReportPanel.current.refresh(store);
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      'aiCodeReviewer.report',
      'AI 代码质量报告',
      column,
      { enableScripts: true, retainContextWhenHidden: true }
    );
    ReportPanel.current = new ReportPanel(panel, store, context);
  }

  private constructor(
    panel: vscode.WebviewPanel,
    private store: ReviewStore,
    _context: vscode.ExtensionContext
  ) {
    this.panel = panel;
    this.refresh(store);

    this.disposables.push(
      store.onDidChange(() => this.refresh(store)),
      panel.onDidDispose(() => this.dispose()),
      panel.webview.onDidReceiveMessage((msg) => this.onMessage(msg))
    );
  }

  private onMessage(msg: any): void {
    if (msg?.type === 'open' && typeof msg.file === 'string') {
      const range =
        typeof msg.line === 'number'
          ? new vscode.Range(Math.max(0, msg.line - 1), 0, Math.max(0, msg.line - 1), 0)
          : undefined;
      vscode.commands.executeCommand('vscode.open', vscode.Uri.file(msg.file), {
        selection: range
      });
    }
  }

  private refresh(store: ReviewStore): void {
    this.panel.webview.html = this.render(store);
  }

  private render(store: ReviewStore): string {
    const results = store.entries();
    const agg = store.aggregate();
    const nonce = String(Date.now());

    const cards = results
      .map((r) => this.renderCard(r))
      .join('\n');

    return /* html */ `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 20px; }
  h1 { font-size: 20px; margin: 0 0 12px; }
  .summary { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 20px; }
  .stat {
    flex: 1; min-width: 120px;
    background: var(--vscode-editorWidget-background);
    border: 1px solid var(--vscode-editorWidget-border);
    border-radius: 6px; padding: 12px 14px;
  }
  .stat .num { font-size: 22px; font-weight: 600; }
  .stat .lbl { font-size: 12px; opacity: 0.75; margin-top: 4px; }
  .file-card {
    background: var(--vscode-editorWidget-background);
    border: 1px solid var(--vscode-editorWidget-border);
    border-radius: 6px; padding: 14px 16px; margin-bottom: 14px;
  }
  .file-title { font-weight: 600; margin-bottom: 6px; display:flex; justify-content: space-between; align-items:center;}
  .file-title a { color: var(--vscode-textLink-foreground); cursor: pointer; text-decoration: none; }
  .file-title a:hover { text-decoration: underline; }
  .badge { display:inline-block; padding: 2px 8px; border-radius: 10px; font-size: 11px; margin-left: 6px; }
  .b-error { background: rgba(244,71,71,0.2); color: #f47474; }
  .b-warn  { background: rgba(255,180,0,0.2); color: #e6b800; }
  .b-info  { background: rgba(75,150,255,0.2); color: #6aa9ff; }
  .b-score { background: rgba(120,220,140,0.15); color: #78dc8c; }
  .issue { padding: 8px 10px; border-left: 3px solid; margin: 6px 0; background: var(--vscode-editor-background); border-radius: 3px;}
  .issue.error   { border-color: #f47474; }
  .issue.warning { border-color: #e6b800; }
  .issue.info    { border-color: #6aa9ff; }
  .issue-title { font-weight: 600; }
  .issue-meta  { font-size: 11px; opacity: 0.7; margin-bottom: 4px; }
  .issue-msg   { white-space: pre-wrap; font-size: 13px; }
  .suggestion  { margin-top: 6px; padding: 6px 8px; background: rgba(120,220,140,0.08); border-radius: 3px; font-family: var(--vscode-editor-font-family); font-size: 12px; white-space: pre-wrap; }
  .empty { opacity: 0.7; padding: 40px; text-align: center; }
</style>
</head>
<body>
  <h1>AI 代码质量报告</h1>
  <div class="summary">
    <div class="stat"><div class="num">${agg.files}</div><div class="lbl">已审查文件</div></div>
    <div class="stat"><div class="num">${agg.issues}</div><div class="lbl">发现问题总数</div></div>
    <div class="stat"><div class="num" style="color:#f47474">${agg.errors}</div><div class="lbl">错误</div></div>
    <div class="stat"><div class="num" style="color:#e6b800">${agg.warnings}</div><div class="lbl">警告</div></div>
    <div class="stat"><div class="num" style="color:#6aa9ff">${agg.infos}</div><div class="lbl">提示</div></div>
    <div class="stat"><div class="num">${agg.avgScore ?? '-'}</div><div class="lbl">平均评分</div></div>
  </div>
  ${results.length === 0 ? `<div class="empty">尚无审查结果，请先运行 "AI Review: 审查当前文件"。</div>` : cards}
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.body.addEventListener('click', (e) => {
      const t = e.target.closest('[data-open]');
      if (!t) return;
      vscode.postMessage({
        type: 'open',
        file: t.getAttribute('data-open'),
        line: Number(t.getAttribute('data-line')) || undefined
      });
    });
  </script>
</body>
</html>`;
  }

  private renderCard(r: FileReviewResult): string {
    const rel = vscode.workspace.asRelativePath(r.filePath);
    const errors = r.issues.filter((i) => i.severity === 'error').length;
    const warns = r.issues.filter((i) => i.severity === 'warning').length;
    const infos = r.issues.filter((i) => i.severity === 'info').length;

    const issuesHtml = r.issues
      .map(
        (i) => `
        <div class="issue ${escapeHtml(i.severity)}">
          <div class="issue-meta">${escapeHtml(i.category)} · L${i.line}${
            i.endLine && i.endLine !== i.line ? '-' + i.endLine : ''
          }${i.ruleId ? ' · ' + escapeHtml(i.ruleId) : ''}</div>
          <div class="issue-title"><a data-open="${escapeAttr(r.filePath)}" data-line="${i.line}">${escapeHtml(
            i.title
          )}</a></div>
          <div class="issue-msg">${escapeHtml(i.message)}</div>
          ${
            i.suggestion
              ? `<div class="suggestion">${escapeHtml(i.suggestion)}</div>`
              : ''
          }
        </div>`
      )
      .join('');

    return `
      <div class="file-card">
        <div class="file-title">
          <a data-open="${escapeAttr(r.filePath)}">${escapeHtml(rel)}</a>
          <div>
            ${r.score !== undefined ? `<span class="badge b-score">评分 ${r.score}</span>` : ''}
            ${errors ? `<span class="badge b-error">${errors} 错误</span>` : ''}
            ${warns ? `<span class="badge b-warn">${warns} 警告</span>` : ''}
            ${infos ? `<span class="badge b-info">${infos} 提示</span>` : ''}
          </div>
        </div>
        ${r.summary ? `<div style="opacity:0.85;margin:6px 0 10px;">${escapeHtml(r.summary)}</div>` : ''}
        ${r.error ? `<div style="color:#f47474;">审查失败：${escapeHtml(r.error)}</div>` : issuesHtml}
      </div>`;
  }

  private dispose(): void {
    ReportPanel.current = undefined;
    while (this.disposables.length) {
      this.disposables.pop()?.dispose();
    }
    this.panel.dispose();
  }
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s);
}

// 保留 IssueSeverity 类型引用，避免未使用告警
export type _Ref = IssueSeverity;
