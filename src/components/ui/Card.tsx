import type { ReactNode } from 'react';
import clsx from 'clsx';

export interface CardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}

export function Card({ children, className, onClick }: CardProps) {
  return (
    <div
      onClick={onClick}
      className={clsx(
        'rounded-[1.25rem] border border-workspace-line bg-white p-4 sm:p-5',
        className,
      )}
    >
      {children}
    </div>
  );
}

export default Card;
