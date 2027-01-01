import React from 'react';
import { getProviderBrand, getProviderInitials } from '@/lib/provider-brand';

export function ProviderLogo({
  providerId,
  providerType,
  name,
  size = 32,
  className = '',
  label,
}: {
  providerId?: string;
  providerType?: string;
  name: string;
  size?: number;
  className?: string;
  /** Supply a label only when the logo stands alone without visible provider text. */
  label?: string;
}) {
  const brand = getProviderBrand({
    id: providerId,
    type: providerType,
    name,
  });
  const decorativeProps = label
    ? { role: 'img' as const, 'aria-label': label }
    : { 'aria-hidden': true as const };
  const numericSize = size <= 24 ? 'sm' : size >= 40 ? 'lg' : 'md';

  if (!brand) {
    return (
      <span
        className={`tl-logo tl-logo-${numericSize} tl-logo-fallback ${className}`.trim()}
        style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.34)) }}
        {...decorativeProps}
      >
        {getProviderInitials(name)}
      </span>
    );
  }

  const logoSrc = `/providers/${brand.slug}.svg`;
  return (
    <span
      className={`tl-logo tl-logo-${numericSize} ${className}`.trim()}
      style={
        {
          width: size,
          height: size,
          '--brand-color': brand.monochrome ? 'var(--text)' : brand.color,
          '--brand-tint': brand.monochrome ? 'var(--text)' : brand.color,
        } as React.CSSProperties
      }
      {...decorativeProps}
    >
      <span
        className="tl-logo-shape"
        style={{
          WebkitMaskImage: `url(${logoSrc})`,
          maskImage: `url(${logoSrc})`,
        }}
      />
    </span>
  );
}
