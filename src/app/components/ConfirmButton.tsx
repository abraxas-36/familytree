import { useEffect, useState } from 'react';
import { t } from '@/utils/language';

interface Props { label: string; question: string; className?: string; name?: string; onConfirm: () => void }

/** Asks in place: the first press shows the question, the second one does it. */
export default function ConfirmButton({ label, question, className, name, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 5000);
    return () => clearTimeout(timer);
  }, [asking]);
  const press = () => {
    setAsking(!asking);
    if (asking) onConfirm();
  };
  return <button type="button" className={className} aria-label={name && (asking ? `${question} ${name}` : t('Delete {0}', name))} onClick={press}>{asking ? question : label}</button>;
}
