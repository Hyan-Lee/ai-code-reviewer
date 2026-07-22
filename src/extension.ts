import * as vscode from 'vscode';
import { getConfig, promptApiKey, clearApiKey } from './config';
import { DiagnosticManager } from './diagnostics';
import { ReviewEngine, shouldSkip } from './reviewEngine';
import { ReviewStore } from './reviewStore';
import { ReportPanel } from './reportPanel';
import { HistoryTreeProvider, IssuesTreeProvider } from './treeViews';
import { StatusBar } from './statusBar';
import { FileReviewResult } from './types';

/** 输出通道（供调试与用户查看 LLM 交互日志） */
let output: vscode.OutputChannel;

export function activate(context: vscode.ExtensionContext): void {
  output = vscode.window.createOutputChannel('AI Code Reviewer');
  const store = new ReviewStore();
  const diag = new DiagnosticManager();
  const engine = new ReviewEngine(context);
  const status = new StatusBar(store);

  // 侧边栏
  const issuesProvider = new IssuesTreeProvider(store);
  const historyProvider = new HistoryTreeProvider(store);
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('aiCodeReviewer.issues', issuesProvider),
    vscode.window.registerTreeDataProvider('aiCodeReviewer.history', historyProvider)
  );

  /** 通用：审查一个 TextDocument */
  const reviewDocument = async (doc: vscode.TextDocument, opts?: { selection?: vscode.Selection }) => {
    const config = getConfig();
    if (shouldSkip(doc.uri, config)) {
      vscode.window.showInformationMessage('AI Review: 当前文件被排除规则过滤，已跳过');
      return;
    }

    const text = opts?.selection && !opts.selection.isEmpty
      ? doc.getText(opts.selection)
      : doc.getText();
    const startLine = opts?.selection && !opts.selection.isEmpty ? opts.selection.start.line + 1 : 1;

    if (!text.trim()) {
      vscode.window.showWarningMessage('AI Review: 内容为空，跳过');
      return;
    }

    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'AI Review', cancellable: true },
      async (progress, token) => {
        progress.report({ message: `正在审查 ${vscode.workspace.asRelativePath(doc.uri)} ...` });
        status.setBusy('审查中');
        const result = await engine.review(
          {
            filePath: doc.uri.fsPath,
            languageId: doc.languageId,
            code: text,
            startLine
          },
          token
        );
        onReviewFinished(doc.uri, result);
      }
    );
  };

  const onReviewFinished = (uri: vscode.Uri, result: FileReviewResult) => {
    const config = getConfig();
    store.set(result.filePath, result);
    if (result.error) {
      output.appendLine(`[ERROR] ${result.filePath}: ${result.error}`);
      vscode.window.showErrorMessage(`AI Review 失败：${result.error}`);
      return;
    }
    diag.apply(uri, result, config.severityThreshold);
    output.appendLine(
      `[OK] ${result.filePath} - ${result.issues.length} 个问题，用时 ${result.durationMs}ms`
    );
    if (result.issues.length === 0) {
      vscode.window.showInformationMessage(
        `AI Review 完成：未发现问题${result.score !== undefined ? `（评分 ${result.score}）` : ''}`
      );
    } else {
      vscode.window.showInformationMessage(
        `AI Review 完成：发现 ${result.issues.length} 个问题${
          result.score !== undefined ? `，评分 ${result.score}` : ''
        }`
      );
    }
  };

  // ===== 命令注册 =====

  context.subscriptions.push(
    vscode.commands.registerCommand('aiCodeReviewer.reviewCurrentFile', async (uri?: vscode.Uri) => {
      const doc = uri
        ? await vscode.workspace.openTextDocument(uri)
        : vscode.window.activeTextEditor?.document;
      if (!doc) {
        vscode.window.showWarningMessage('AI Review: 没有可审查的文件');
        return;
      }
      await reviewDocument(doc);
    }),

    vscode.commands.registerCommand('aiCodeReviewer.reviewSelection', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage('AI Review: 没有可审查的编辑器');
        return;
      }
      await reviewDocument(editor.document, { selection: editor.selection });
    }),

    vscode.commands.registerCommand('aiCodeReviewer.reviewWorkspace', async () => {
      const config = getConfig();
      const files = await vscode.workspace.findFiles(
        '**/*.{ts,tsx,js,jsx,py,go,java,cs,rb,rs,php,cpp,c,h,hpp,vue,swift,kt,scala,sh}',
        `{${config.excludeGlobs.join(',')}}`,
        200
      );
      if (files.length === 0) {
        vscode.window.showInformationMessage('AI Review: 未找到可审查的文件');
        return;
      }
      const confirmed = await vscode.window.showWarningMessage(
        `即将审查 ${files.length} 个文件，可能产生较多 LLM 调用费用，是否继续？`,
        { modal: true },
        '继续'
      );
      if (confirmed !== '继续') {
        return;
      }
      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'AI Review 工作区', cancellable: true },
        async (progress, token) => {
          let i = 0;
          for (const file of files) {
            if (token.isCancellationRequested) {
              break;
            }
            i += 1;
            progress.report({
              message: `(${i}/${files.length}) ${vscode.workspace.asRelativePath(file)}`,
              increment: 100 / files.length
            });
            try {
              const doc = await vscode.workspace.openTextDocument(file);
              const result = await engine.review(
                {
                  filePath: doc.uri.fsPath,
                  languageId: doc.languageId,
                  code: doc.getText()
                },
                token
              );
              onReviewFinished(doc.uri, result);
            } catch (err: any) {
              output.appendLine(`[ERROR] ${file.fsPath}: ${err?.message ?? err}`);
            }
          }
        }
      );
      ReportPanel.show(context, store);
    }),

    vscode.commands.registerCommand('aiCodeReviewer.reviewGitDiff', async () => {
      const gitExt = vscode.extensions.getExtension('vscode.git')?.exports;
      const api = gitExt?.getAPI?.(1);
      const repo = api?.repositories?.[0];
      if (!repo) {
        vscode.window.showWarningMessage('AI Review: 未检测到 Git 仓库');
        return;
      }
      const changes = [...repo.state.workingTreeChanges, ...repo.state.indexChanges];
      const files = Array.from(new Set(changes.map((c: any) => c.uri.fsPath)));
      if (files.length === 0) {
        vscode.window.showInformationMessage('AI Review: 当前没有 Git 变更');
        return;
      }
      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'AI Review Git 变更', cancellable: true },
        async (progress, token) => {
          let i = 0;
          for (const fp of files) {
            if (token.isCancellationRequested) {
              break;
            }
            i += 1;
            progress.report({
              message: `(${i}/${files.length}) ${vscode.workspace.asRelativePath(fp)}`,
              increment: 100 / files.length
            });
            try {
              const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fp));
              const result = await engine.review(
                {
                  filePath: doc.uri.fsPath,
                  languageId: doc.languageId,
                  code: doc.getText()
                },
                token
              );
              onReviewFinished(doc.uri, result);
            } catch (err: any) {
              output.appendLine(`[ERROR] ${fp}: ${err?.message ?? err}`);
            }
          }
        }
      );
      ReportPanel.show(context, store);
    }),

    vscode.commands.registerCommand('aiCodeReviewer.showReport', () => {
      ReportPanel.show(context, store);
    }),

    vscode.commands.registerCommand('aiCodeReviewer.clearDiagnostics', () => {
      diag.clear();
      store.clear();
      vscode.window.showInformationMessage('AI Review: 已清除所有审查标记');
    }),

    vscode.commands.registerCommand('aiCodeReviewer.configureApiKey', async () => {
      const action = await vscode.window.showQuickPick(
        [
          { label: '$(key) 设置 / 更新 API Key', value: 'set' },
          { label: '$(trash) 清除已保存的 API Key', value: 'clear' }
        ],
        { placeHolder: '选择操作' }
      );
      if (action?.value === 'set') {
        await promptApiKey(context);
      } else if (action?.value === 'clear') {
        await clearApiKey(context);
        vscode.window.showInformationMessage('AI Code Reviewer: 已清除 API Key');
      }
    })
  );

  // 保存自动审查
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(async (doc) => {
      const config = getConfig();
      if (!config.reviewOnSave) {
        return;
      }
      if (doc.uri.scheme !== 'file') {
        return;
      }
      if (shouldSkip(doc.uri, config)) {
        return;
      }
      await reviewDocument(doc);
    })
  );

  context.subscriptions.push({ dispose: () => diag.dispose() });
  context.subscriptions.push({ dispose: () => status.dispose() });
  context.subscriptions.push({ dispose: () => store.dispose() });
  context.subscriptions.push(output);

  output.appendLine('AI Code Reviewer activated.');
}

export function deactivate(): void {
  output?.dispose();
}
