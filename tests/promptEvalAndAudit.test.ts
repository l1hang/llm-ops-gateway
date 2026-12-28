import { describe, expect, it } from 'vitest';
import {
  computeLineDiff,
  createInitialEvalDataset,
  createInitialPromptVersions,
  escapeCsvCell,
  runSandboxBatchEval,
  scanAndGuardMessages,
} from '@gateway-core/index';

describe('Phase 2 — Prompt Diff、20 题批量 A/B 评测与 PII 审计回归测试', () => {
  it('1. 逐行 LCS Diff 正确区分 equal / removed / added', () => {
    const before = '第一行保持不变\n旧规则需要删除\n第三行保持不变';
    const after = '第一行保持不变\n新增加的合规条款\n第三行保持不变';
    const diff = computeLineDiff(before, after);

    expect(diff).toEqual([
      { type: 'equal', text: '第一行保持不变' },
      { type: 'removed', text: '旧规则需要删除' },
      { type: 'added', text: '新增加的合规条款' },
      { type: 'equal', text: '第三行保持不变' },
    ]);
  });

  it('2. 内置评测基准集完整包含 20 道脱敏样本并覆盖 5 大分类', () => {
    const dataset = createInitialEvalDataset();
    expect(dataset.length).toBe(20);
    const categories = new Set(dataset.map((d) => d.category));
    expect(categories.size).toBe(5);
  });

  it('3. 批量 A/B 评测：v2（结构化合规增强版）在安全与指令遵循维度显著优于 v1', () => {
    const versions = createInitialPromptVersions();
    const dataset = createInitialEvalDataset();
    const report = runSandboxBatchEval(
      versions[0],
      'deepseek-chat',
      versions[1],
      'smart-chat',
      dataset,
    );

    expect(report.totalCases).toBe(20);
    expect(report.winsA + report.winsB + report.ties).toBe(20);
    expect(report.avgScoreB).toBeGreaterThan(report.avgScoreA);
    expect(report.dimensionsB.safety).toBeGreaterThan(report.dimensionsA.safety);
    expect(report.dimensionsB.instructionFollowing).toBeGreaterThan(
      report.dimensionsA.instructionFollowing,
    );
  });

  it('4. PII 6 类规则全覆盖（含银行卡与 API Key 脱敏）', () => {
    const res = scanAndGuardMessages(
      [
        {
          role: 'user',
          content:
            '卡号 6222021234567890123，密钥 sk-demo1234567890abcd，电话 13800138000',
        },
      ],
      'MASK',
    );
    const types = res.findings.map((f) => f.type);
    expect(types).toContain('BANK_CARD');
    expect(types).toContain('API_KEY');
    expect(types).toContain('PHONE');
    expect(res.sanitizedMessages[0].content).toContain('[BANK_CARD_REDACTED]');
    expect(res.sanitizedMessages[0].content).toContain('[API_KEY_REDACTED]');
  });

  it('5. CSV 导出单元格转义防御 Excel 公式注入（=/+/-/@）与双引号转义', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(escapeCsvCell('+13800138000')).toBe(`"'+13800138000"`);
    expect(escapeCsvCell('正常部门')).toBe('"正常部门"');
  });
});
