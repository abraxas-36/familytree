import { FormEvent, useEffect, useRef, useState } from 'react';
import type { FamilyFile } from '@/types/family';
import { isImage } from '@/utils/files';
import { t } from '@/utils/language';
import ConfirmButton from './ConfirmButton';

interface Props {
  file: FamilyFile;
  canEdit: boolean;
  fileUrl: (id: string) => string;
  onClose: () => void;
  onSave: (file: FamilyFile) => void;
  onDelete: () => void;
  onUseAsPortrait: () => void;
}

export default function FileDialog({ file, canEdit, fileUrl, onClose, onSave, onDelete, onUseAsPortrait }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(file.title);
  const [date, setDate] = useState(file.date);
  useEffect(() => { dialog.current?.showModal(); }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({ ...file, title: title.trim(), date: date.trim() });
  };

  return (
    <dialog ref={dialog} onClose={onClose} onClick={event => { if (event.target === dialog.current) onClose(); }}>
      <div className="section-title">
        <h2>{file.title || t('Untitled')}</h2>
        <button className="icon" aria-label={t('Close')} onClick={onClose}>×</button>
      </div>
      <div className="viewer">
        {isImage(file)
          // eslint-disable-next-line @next/next/no-img-element -- private file at its full size
          ? <img src={fileUrl(file.id)} alt={file.title} />
          : <a className="button primary" href={fileUrl(file.id)} target="_blank" rel="noopener">{t('Open file')}</a>}
      </div>
      <div className="actions">
        {isImage(file) && <a className="button" href={fileUrl(file.id)} target="_blank" rel="noopener">{t('Full size')}</a>}
        {canEdit && isImage(file) && file.kind === 'photo' && <button onClick={onUseAsPortrait}>{t('Use as portrait')}</button>}
        {canEdit && <ConfirmButton className="quiet" label={t('Delete')} question={t('Delete for good?')} onConfirm={onDelete} />}
      </div>
      {canEdit ? (
        <form onSubmit={submit}>
          <label>{t('Title')}<input value={title} maxLength={200} onChange={event => setTitle(event.target.value)} /></label>
          <label>{t('Date')}<input value={date} maxLength={60} placeholder={t('June 1954')} onChange={event => setDate(event.target.value)} /></label>
          <button className="primary">{t('Save')}</button>
        </form>
      ) : file.date && <p>{file.date}</p>}
    </dialog>
  );
}
