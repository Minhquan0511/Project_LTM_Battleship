import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import './ConfirmDialog.css';

export interface DialogAction {
  label: string;
  variant: 'primary' | 'secondary' | 'danger';
  onClick: () => void;
}

interface ConfirmDialogProps {
  /** Màu huy hiệu và khối chi tiết */
  tone: string;
  detailInk: string;
  icon: string;
  title: string;
  subtitle: string;
  /** Nội dung khối chi tiết (mặc định cao 105px) */
  detail: ReactNode;
  detailHeight?: number;
  /** Dòng ghi chú giữa khối chi tiết và hai nút (khung 19) */
  note?: string;
  actions: [DialogAction, DialogAction];
  footnote?: string;
  /** Nhấn Esc = hành động bên trái */
  onDismiss?: () => void;
}

/**
 * Hộp thoại xác nhận dùng chung cho khung 17, 18, 19, 21 (và 67):
 * lớp nền rgba(234,247,254,.88) phủ vùng nội dung, thẻ 668px tại (386, 151).
 */
export function ConfirmDialog({ tone, detailInk, icon, title, subtitle, detail, detailHeight = 105, note, actions, footnote, onDismiss }: ConfirmDialogProps) {
  const host = useRef<HTMLElement | null>(document.getElementById('screen-content'));
  const [, force] = useState(0);
  const firstButton = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) {
      host.current = document.getElementById('screen-content');
      force((n) => n + 1);
    }
    firstButton.current?.querySelector<HTMLButtonElement>('button:last-child')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onDismiss?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);

  const buttonsTop = 232 + detailHeight + (note ? 76 : 36);
  const height = buttonsTop + 50 + (footnote ? 66 : 31);

  const dialog = (
    <div className="dialog-layer">
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title" style={{ height }}>
        <span className="dialog__badge" style={{ background: tone }}>
          <img src={icon} width={44} height={44} alt="" />
        </span>
        <h2 id="dialog-title" className="display dialog__title">
          {title}
        </h2>
        <p className="dialog__subtitle">{subtitle}</p>
        <div className="dialog__detail" style={{ background: tone, color: detailInk, height: detailHeight }}>
          {detail}
        </div>
        {note && <p className="dialog__note">{note}</p>}
        <div className="dialog__actions" style={{ top: buttonsTop }} ref={firstButton}>
          {actions.map((a, i) => (
            <Button
              key={a.label}
              variant={a.variant === 'danger' ? 'secondary' : a.variant}
              className={a.variant === 'danger' ? 'dialog__danger' : undefined}
              width={i === 0 ? 270 : 326}
              height={50}
              radius={14}
              onClick={a.onClick}
            >
              {a.label}
            </Button>
          ))}
        </div>
        {footnote && (
          <p className="dialog__footnote" style={{ top: buttonsTop + 74 }}>
            {footnote}
          </p>
        )}
      </div>
    </div>
  );

  return host.current ? createPortal(dialog, host.current) : null;
}
