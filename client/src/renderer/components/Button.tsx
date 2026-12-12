import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import './Button.css';

type Variant = 'primary' | 'secondary' | 'mint' | 'muted';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  /** Bóng đổ "nổi" 0 4px 0 #173b54 như các nút CTA lớn trong Figma */
  pop?: boolean;
  width?: number;
  height?: number;
  radius?: number;
  fontSize?: number;
  children: ReactNode;
}

export function Button({
  variant = 'secondary',
  pop = false,
  width,
  height = 48,
  radius = 13,
  fontSize = 15,
  className = '',
  style,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const sizing: CSSProperties = { width, height, borderRadius: radius, fontSize, ...style };
  return (
    <button
      type={type}
      className={`btn btn--${variant}${pop ? ' btn--pop' : ''} ${className}`}
      style={sizing}
      {...rest}
    >
      {children}
    </button>
  );
}
