import * as vscode from 'vscode';
import { ReviewStore } from './reviewStore';
import { FileReviewResult, IssueSeverity, ReviewIssue } from './types';

/** 侧边栏 - 审查问题（按文件分组） */
export class IssuesTreeProvider
  implements vscode.TreeDataProvider<IssueNode | FileNode>
{
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  constructor(private store: ReviewStore) {
    store.onDidChange(() => this._onDidChange.fire());
  }

  getTreeItem(element: IssueNode | FileNode): vscode.TreeItem {
    return element.toItem();
  }

  getChildren(element?: IssueNode | FileNode): Thenable<(IssueNode | FileNode)[]> {
    if (!element) {
      const files = this.store.entries().filter((r) => r.issues.length > 0);
      return Promise.resolve(files.map((r) => new FileNode(r)));
    }
    if (element instanceof FileNode) {
      return Promise.resolve(element.result.issues.map((i) => new IssueNode(element.result, i)));
    }
    return Promise.resolve([]);
  }
}

class FileNode {
  constructor(public readonly result: FileReviewResult) {}
  toItem(): vscode.TreeItem {
    const uri = vscode.Uri.file(this.result.filePath);
    const item = new vscode.TreeItem(uri, vscode.TreeItemCollapsibleState.Expanded);
    item.description = `${this.result.issues.length} 个问题` +
      (this.result.score !== undefined ? ` · ${this.result.score} 分` : '');
    item.resourceUri = uri;
    item.iconPath = vscode.ThemeIcon.File;
    return item;
  }
}

class IssueNode {
  constructor(public readonly result: FileReviewResult, public readonly issue: ReviewIssue) {}
  toItem(): vscode.TreeItem {
    const item = new vscode.TreeItem(this.issue.title, vscode.TreeItemCollapsibleState.None);
    item.description = `L${this.issue.line} · ${this.issue.category}`;
    item.tooltip = this.issue.message;
    item.iconPath = new vscode.ThemeIcon(iconForSeverity(this.issue.severity));
    item.command = {
      command: 'vscode.open',
      title: 'Open',
      arguments: [
        vscode.Uri.file(this.result.filePath),
        {
          selection: new vscode.Range(
            Math.max(0, this.issue.line - 1),
            0,
            Math.max(0, (this.issue.endLine ?? this.issue.line) - 1),
            0
          )
        }
      ]
    };
    return item;
  }
}

function iconForSeverity(s: IssueSeverity): string {
  return s === 'error' ? 'error' : s === 'warning' ? 'warning' : 'info';
}

/** 侧边栏 - 审查历史 */
export class HistoryTreeProvider implements vscode.TreeDataProvider<HistoryNode> {
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  constructor(private store: ReviewStore) {
    store.onDidChange(() => this._onDidChange.fire());
  }

  getTreeItem(element: HistoryNode): vscode.TreeItem {
    return element.toItem();
  }

  getChildren(): Thenable<HistoryNode[]> {
    return Promise.resolve(this.store.entries().map((r) => new HistoryNode(r)));
  }
}

class HistoryNode {
  constructor(public readonly result: FileReviewResult) {}
  toItem(): vscode.TreeItem {
    const item = new vscode.TreeItem(
      vscode.workspace.asRelativePath(this.result.filePath),
      vscode.TreeItemCollapsibleState.None
    );
    const date = new Date(this.result.reviewedAt);
    item.description = `${date.toLocaleTimeString()} · ${this.result.issues.length} 个问题`;
    item.tooltip = this.result.summary ?? '';
    item.iconPath = new vscode.ThemeIcon('history');
    item.command = {
      command: 'vscode.open',
      title: 'Open',
      arguments: [vscode.Uri.file(this.result.filePath)]
    };
    return item;
  }
}
