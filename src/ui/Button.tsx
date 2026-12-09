import { forwardRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './Button.css';

export type ButtonRole =
  | 'normal'
  | 'plain'
  | 'primary'
  | 'cancel'
  | 'destructive'
  | 'destructive-solid';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  roleVariant?: ButtonRole;
  size?: ButtonSize;
  shape?: 'rounded' | 'capsule';
  iconOnly?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    roleVariant = 'normal',
    size = 'md',
    shape = 'rounded',
    iconOnly = false,
    leadingIcon,
    trailingIcon,
    type = 'button',
    className = '',
    children,
    ...rest
  },
  ref,
) {
  const classes = [
    'btn',
    `btn--${roleVariant}`,
    size !== 'md' ? `btn--${size}` : '',
    shape === 'capsule' ? 'btn--capsule' : '',
    iconOnly ? 'btn--icon' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button ref={ref} type={type} className={classes} {...rest}>
      {leadingIcon}
      {children}
      {trailingIcon}
    </button>
  );
});
