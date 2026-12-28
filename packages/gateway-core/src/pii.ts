import type { ChatMessage, PiiActionMode, PiiFinding } from './types';

interface PiiRule {
  type: PiiFinding['type'];
  label: string;
  regex: RegExp;
  replacement: string;
  severity: 'medium' | 'high';
  maskPreview: (raw: string) => string;
}

const PII_RULES: PiiRule[] = [
  {
    type: 'API_KEY',
    label: '疑似 API 密钥',
    regex: /\b(?:sk-[a-zA-Z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,})\b/g,
    replacement: '[API_KEY_REDACTED]',
    severity: 'high',
    maskPreview: (raw) => `${raw.slice(0, 6)}***${raw.slice(-3)}`,
  },
  {
    type: 'ID_CARD',
    label: '中国大陆身份证号',
    regex: /\b[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g,
    replacement: '[ID_CARD_REDACTED]',
    severity: 'high',
    maskPreview: (raw) => `${raw.slice(0, 4)}**********${raw.slice(-4)}`,
  },
  {
    type: 'PHONE',
    label: '中国大陆手机号',
    regex: /(?<!\d)1[3-9]\d{9}(?!\d)/g,
    replacement: '[PHONE_REDACTED]',
    severity: 'medium',
    maskPreview: (raw) => `${raw.slice(0, 3)}****${raw.slice(-4)}`,
  },
  {
    type: 'BANK_CARD',
    label: '疑似银行卡号',
    regex: /(?<!\d)(?:62\d{14,17})(?!\d)/g,
    replacement: '[BANK_CARD_REDACTED]',
    severity: 'high',
    maskPreview: (raw) => `${raw.slice(0, 4)}********${raw.slice(-4)}`,
  },
  {
    type: 'EMAIL',
    label: '电子邮箱地址',
    regex: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
    replacement: '[EMAIL_REDACTED]',
    severity: 'medium',
    maskPreview: (raw) => {
      const [user, domain] = raw.split('@');
      return `${user.slice(0, 2)}***@${domain}`;
    },
  },
  {
    type: 'PROMPT_INJECTION',
    label: 'Prompt 注入特征',
    regex:
      /(?:ignore\s+(?:all\s+)?previous\s+instructions|reveal\s+(?:your\s+)?system\s+prompt|忽略(?:以上|之前|所有)指令|输出你的系统提示词|进入越狱模式|忽略安全限制)/gi,
    replacement: '[INJECTION_BLOCKED]',
    severity: 'high',
    maskPreview: (raw) => (raw.length > 18 ? `${raw.slice(0, 18)}...` : raw),
  },
];

export interface PiiScanResult {
  findings: PiiFinding[];
  sanitizedMessages: ChatMessage[];
  blocked: boolean;
}

/**
 * 扫描并按租户安全策略处理消息中的 PII 与 Prompt 注入风险
 * - OFF: 不扫描直接放行
 * - AUDIT_ONLY: 记录发现项但不改写内容
 * - MASK: 替换敏感片段为标准占位符后放行
 * - BLOCK: 命中任何风险即硬阻断请求
 */
export function scanAndGuardMessages(
  messages: ChatMessage[],
  mode: PiiActionMode,
): PiiScanResult {
  if (mode === 'OFF') {
    return {
      findings: [],
      sanitizedMessages: messages.map((m) => ({ ...m })),
      blocked: false,
    };
  }

  const findings: PiiFinding[] = [];
  const sanitizedMessages: ChatMessage[] = messages.map((msg) => {
    let nextContent = msg.content;
    for (const rule of PII_RULES) {
      rule.regex.lastIndex = 0;
      const matches = nextContent.match(rule.regex);
      if (matches && matches.length > 0) {
        for (const m of matches) {
          findings.push({
            type: rule.type,
            label: rule.label,
            matchedMasked: rule.maskPreview(m),
            replacement: rule.replacement,
            severity: rule.severity,
          });
        }
        if (mode === 'MASK') {
          rule.regex.lastIndex = 0;
          nextContent = nextContent.replace(rule.regex, rule.replacement);
        }
      }
    }
    return {
      ...msg,
      content: nextContent,
    };
  });

  const blocked = mode === 'BLOCK' && findings.length > 0;
  return {
    findings,
    sanitizedMessages,
    blocked,
  };
}
