import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva('button', {
  variants: {
    variant: { primary: 'button-primary', secondary: 'button-secondary', ghost: 'button-ghost' },
  },
  defaultVariants: { variant: 'primary' },
});

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & {
  asChild?: boolean;
  pending?: boolean;
};

export function Button({ className, variant, asChild = false, pending = false, children, type = 'button', disabled, ...props }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, className }));
  if (asChild) return <Slot data-slot="button" className={classes} {...props}>{children}</Slot>;

  return <button {...props} data-slot="button" className={classes} type={type} disabled={disabled || pending} aria-busy={pending || props['aria-busy']}>
    {pending && <LoaderCircle size={15} className="shrink-0 motion-safe:animate-spin" aria-hidden />}
    {children}
  </button>;
}
