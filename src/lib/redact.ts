export function maskSecret(value?: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function redactText(input: string): string {
  if (!input) return '';
  return input
    .replace(/Bearer\s+[A-Za-z0-9._\-+=/]+/gi, 'Bearer [REDACTED]')
    .replace(/sk-tl-[A-Za-z0-9_-]{8,}/g, 'sk-tl-[REDACTED]')
    .replace(/sk-(?:proj-|ant-|or-v1-)?[A-Za-z0-9_-]{12,}/g, 'sk-[REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, 'AIza[REDACTED]')
    .replace(/gsk_[A-Za-z0-9]{16,}/g, 'gsk_[REDACTED]')
    .replace(/xai-[A-Za-z0-9]{16,}/g, 'xai-[REDACTED]')
    .replace(/ghp_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}/g, 'gh-[REDACTED]');
}
