import { Download, FileText, Image as ImageIcon } from 'lucide-react';

type MessageAttachmentData = {
  id: string;
  message_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
};

type MessageAttachmentProps = {
  attachment: MessageAttachmentData;
  previewUrl?: string;
  onDownload: (storagePath: string, fileName: string) => void;
};

/** Compact, accessible presentation for a privately stored chat attachment. */
export function MessageAttachment({ attachment, previewUrl, onDownload }: MessageAttachmentProps) {
  const isImage = attachment.mime_type.startsWith('image/');
  return (
    <div className="stage28-attachment kl-chat-attachment">
      {isImage && previewUrl ? (
        <img loading="lazy" decoding="async" src={previewUrl} alt={attachment.file_name} />
      ) : (
        <span className="kl-chat-file-icon">{isImage ? <ImageIcon size={18} /> : <FileText size={18} />}</span>
      )}
      <button
        type="button"
        className="button button-small button-outline"
        onClick={() => onDownload(attachment.storage_path, attachment.file_name)}
      >
        <Download size={14} />
        <span>{attachment.file_name}</span>
        <small>{Math.ceil(attachment.file_size / 1024)} KB</small>
      </button>
    </div>
  );
}
