/* Hallmark · component: action-icon-button · genre: editorial · theme: ocop-locked-tokens
 * states: default · hover · focus · active · disabled · loading · error · success
 * contrast: pass (uses locked tokens from tokens.css / workspace.css)
 */
import { cloneElement, type ReactElement, type ReactNode } from 'react';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import type { ButtonProps } from '@/types/ui';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

type IconButtonSize = 'icon' | 'icon-sm' | 'icon-xs';

export interface ActionIconButtonProps {
  icon: ReactNode;
  label: string;
  tooltip?: string;
  variant?: ButtonProps['variant'];
  size?: IconButtonSize;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  onClick?: () => void;
  /** Optional router Link element; receives aria-label and the icon automatically. */
  children?: ReactElement<Record<string, unknown>>;
}

export function ActionIconButton({
  icon,
  label,
  tooltip,
  variant = 'secondary',
  size = 'icon-sm',
  disabled = false,
  loading = false,
  className,
  onClick,
  children,
}: ActionIconButtonProps) {
  const content = loading ? <Spinner className='size-4' /> : icon;
  const trigger = children ? (
    <Button asChild variant={variant} size={size} className={className}>
      {cloneElement(children, { 'aria-label': label }, content)}
    </Button>
  ) : (
    <Button
      type='button'
      variant={variant}
      size={size}
      className={className}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-label={label}
      onClick={onClick}
    >
      {content}
    </Button>
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>{trigger}</TooltipTrigger>
      <TooltipContent>{tooltip ?? label}</TooltipContent>
    </Tooltip>
  );
}

type PresetActionIconButtonProps = Omit<ActionIconButtonProps, 'icon'>;

export function ViewDetailIconButton({
  variant = 'secondary',
  tooltip = 'Xem chi tiết',
  ...props
}: PresetActionIconButtonProps) {
  return (
    <ActionIconButton
      icon={<Eye className='size-4' aria-hidden='true' />}
      variant={variant}
      tooltip={tooltip}
      {...props}
    />
  );
}

export function EditIconButton({
  variant = 'secondary',
  tooltip = 'Chỉnh sửa',
  ...props
}: PresetActionIconButtonProps) {
  return (
    <ActionIconButton
      icon={<Pencil className='size-4' aria-hidden='true' />}
      variant={variant}
      tooltip={tooltip}
      {...props}
    />
  );
}

export function DeleteIconButton({
  variant = 'destructive',
  tooltip = 'Xóa',
  ...props
}: PresetActionIconButtonProps) {
  return (
    <ActionIconButton
      icon={<Trash2 className='size-4' aria-hidden='true' />}
      variant={variant}
      tooltip={tooltip}
      {...props}
    />
  );
}
