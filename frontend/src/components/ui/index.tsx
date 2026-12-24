import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>;
}
export function Card({ children, className = '', ...props }: HTMLAttributes<HTMLElement>) { return <section className={`card ${className}`} {...props}>{children}</section>; }
export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'amber' | 'red' | 'blue' }) { return <span className={`badge badge-${tone}`}>{children}</span>; }
export function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow?: string; title: string; subtitle?: string; action?: ReactNode }) { return <div className="page-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{subtitle && <p className="page-subtitle">{subtitle}</p>}</div>{action}</div>; }
export function Loading({ label = 'Loading...' }: { label?: string }) { return <div className="loading"><span className="spinner" />{label}</div>; }
export function ErrorMessage({ message }: { message: string }) { return <div className="alert alert-error" role="alert">{message}</div>; }
export function EmptyState({ title, detail }: { title: string; detail: string }) { return <div className="empty-state"><div className="empty-mark">—</div><strong>{title}</strong><span>{detail}</span></div>; }
