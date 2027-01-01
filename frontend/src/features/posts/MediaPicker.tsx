import { type ChangeEvent, type Dispatch, type SetStateAction, useState } from 'react';
import { Icon } from '../../shared/components/Icon';
import { uploadMedia } from './api';
import { type PickedFile, releasePreviews } from './picked-file';

const MAX_FILES = 4;
const MAX_AV_BYTES = 40 * 1024 * 1024;

interface AttachButtonProps {
  count: number;
  onChange: Dispatch<SetStateAction<PickedFile[]>>;
  disabled: boolean;
  /** Ejecuta la subida mostrando su estado y sus errores. */
  run(action: () => Promise<void>): Promise<void>;
}

export function AttachButton({ count, onChange, disabled, run }: AttachButtonProps) {
  const full = count >= MAX_FILES;

  function add(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.target.files ?? [])].slice(0, MAX_FILES - count);
    // Permite volver a elegir el mismo archivo.
    event.target.value = '';
    void run(async () => {
      for (const file of chosen) {
        if (file.size > MAX_AV_BYTES) throw new Error('El archivo supera 40 MB.');
        const { id } = await uploadMedia(file);
        const previewUrl =
          typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '';
        onChange((all) => [
          ...all,
          { id, name: file.name, description: '', mediaType: file.type, previewUrl },
        ]);
      }
    });
  }

  return (
    <label
      className={full || disabled ? 'attach disabled' : 'attach'}
      title="Añadir imágenes, audio o vídeo"
    >
      <Icon name="image" />
      <span className="sr-only">Añadir imágenes, audio o vídeo</span>
      <input
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/ogg,.m4a"
        multiple
        disabled={full || disabled}
        onChange={add}
      />
    </label>
  );
}

interface MediaPreviewsProps {
  files: PickedFile[];
  onChange: Dispatch<SetStateAction<PickedFile[]>>;
  sensitive: boolean;
  /** Con aviso de contenido no se puede desmarcar. */
  forced: boolean;
  onSensitive(value: boolean): void;
}

export function MediaPreviews(props: MediaPreviewsProps) {
  const { files, onChange, sensitive, forced, onSensitive } = props;
  const [editing, setEditing] = useState('');
  if (files.length === 0) return null;
  const veiled = sensitive || forced;
  const current = files.find((file) => file.id === editing);
  const missing = files.filter((file) => !file.description.trim()).length;

  function remove(file: PickedFile) {
    releasePreviews([file]);
    onChange((all) => all.filter((other) => other.id !== file.id));
  }

  const describe = (id: string, description: string) =>
    onChange((all) =>
      all.map((other) => (other.id === id ? { ...other, description } : other)),
    );

  return (
    <>
      <ul className="thumbs">
        {files.map((file) => (
          <li key={file.id} className={veiled ? 'thumb veiled' : 'thumb'}>
            <Preview file={file} />
            <button
              type="button"
              className="thumb-button thumb-alt"
              aria-label={`Texto alternativo de ${file.name}`}
              aria-expanded={editing === file.id}
              onClick={() => setEditing(editing === file.id ? '' : file.id)}
            >
              <Icon name={file.description.trim() ? 'check' : 'plus'} />
              ALT
            </button>
            <span className="thumb-actions">
              <button
                type="button"
                className="thumb-button"
                aria-label="Marcar como sensible"
                title={veiled ? 'Se verá difuminado' : 'Marcar como sensible'}
                aria-pressed={veiled}
                disabled={forced}
                onClick={() => onSensitive(!sensitive)}
              >
                <Icon name={veiled ? 'eyeOff' : 'eye'} />
              </button>
              <button
                type="button"
                className="thumb-button"
                aria-label={`Quitar ${file.name}`}
                title="Quitar"
                onClick={() => remove(file)}
              >
                <Icon name="trash" />
              </button>
            </span>
          </li>
        ))}
      </ul>
      {current && (
        <label>
          Texto alternativo (ALT) de «{current.name}»
          <textarea
            className="alt-text"
            rows={2}
            maxLength={1500}
            placeholder="Describe lo que se ve, para quien no puede verlo"
            value={current.description}
            onChange={(event) => describe(current.id, event.target.value)}
          />
        </label>
      )}
      {veiled && (
        <p className="note">
          <Icon name="eyeOff" />
          Los adjuntos se verán difuminados.
        </p>
      )}
      {missing > 0 && (
        <p className="note">
          <Icon name="warning" />
          {missing === 1
            ? 'Un adjunto no tiene texto alternativo.'
            : `${missing} adjuntos no tienen texto alternativo.`}
        </p>
      )}
    </>
  );
}

function Preview({ file }: { file: PickedFile }) {
  const kind = file.mediaType.split('/')[0];
  if (file.previewUrl && kind === 'image') return <img src={file.previewUrl} alt="" />;
  if (file.previewUrl && kind === 'video') {
    return <video src={file.previewUrl} muted preload="metadata" aria-hidden="true" />;
  }
  return (
    <span className="thumb-name">
      <Icon name={kind === 'audio' ? 'music' : 'image'} />
      {file.name}
    </span>
  );
}
