import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

type Props = {
  title: string;
  children: ReactNode;
  className?: string;
  onClose: () => void;
};

// Native dialogs keep keyboard focus in the open panel and return it to the trigger.
export default function AtelierDialog({ title, children, className = '', onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    return () => dialog.close?.();
  }, []);

  return (
    <dialog
      ref={ref}
      className={'atelier-dialog ' + className}
      aria-label={title}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === ref.current) onClose(); }}
    >
      <div className="dialog-body">
        <button className="dialog-close" onClick={onClose} aria-label={'Close ' + title}><X size={19}/></button>
        {children}
      </div>
    </dialog>
  );
}
