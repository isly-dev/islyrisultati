'use client';
import { useFormStatus } from 'react-dom';
import { useT } from '@/components/Lang';

export function Submit({ children }: { children: React.ReactNode }) {
  const t = useT();
  const { pending } = useFormStatus();
  return <button disabled={pending} className="btn-primary w-full">{pending ? t('Un attimo…') : children}</button>;
}
