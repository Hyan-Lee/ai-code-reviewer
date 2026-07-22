import * as vscode from 'vscode';
import { ReviewStore } from './reviewStore';

/**
 * 底部状态栏：展示总问题数与快捷入口
 */
export class StatusBar {
  private readonly item: vscode.StatusBarItem;
  private disposables: vscode.Disposable[] = [];

  constructor(store: ReviewStore) {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.item.command = 'aiCodeReviewer.showReport';
    this.item.tooltip = '打开 AI 代码质量报告';
    this.disposables.push(store.onDidChange(() => this.update(store)));
    this.update(store);
    this.item.show();
  }

  private update(store: ReviewStore): void {
    const agg = store.aggregate();
    if (agg.files === 0) {
      this.item.text = '$(shield) AI Review';
      return;
    }
    this.item.text = `$(shield) ${agg.issues} 个问题${
      agg.avgScore !== undefined ? ` · ${agg.avgScore} 分` : ''
    }`;
  }

  setBusy(msg = '审查中...'): void {
    this.item.text = `$(sync~spin) ${msg}`;
  }

  dispose(): void {
    this.item.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
