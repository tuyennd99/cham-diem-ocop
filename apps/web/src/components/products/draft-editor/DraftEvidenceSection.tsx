import { FileUp, Film, Trash2, Upload } from 'lucide-react';
import { messageOf } from '@/lib/api-error';
import {
  isVideoFileName,
  MAX_PRODUCT_FILE_BYTES,
  MAX_PRODUCT_FILES,
  MAX_PRODUCT_VIDEO_BYTES,
  MAX_PRODUCT_VIDEOS,
  PRODUCT_DOCUMENT_IMAGE_ACCEPT,
  PRODUCT_VIDEO_ACCEPT,
  validateProductFile,
} from '@/lib/attachments';
import type { ProductDraftFieldErrorKey } from '@/lib/save-product-draft';
import type { ImagePreviewItem } from '@/components/image-preview-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  FileUpload,
  FileUploadClear,
  FileUploadDropzone,
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadItemPreview,
  FileUploadList,
  FileUploadTrigger,
} from '@/components/ui/file-upload';
import { Label } from '@/components/ui/label';
import type { ProductDraftFormHandle } from './DraftRegistrationUnitSection';

export interface DraftEvidenceSectionProps {
  form: ProductDraftFormHandle;
  busy: boolean;
  reviewRequired: boolean;
  files: File[];
  videoFiles: File[];
  totalRegularFilesCount: number;
  totalVideoFilesCount: number;
  remainingFileSlots: number;
  remainingVideoSlots: number;
  previewItems: ImagePreviewItem[];
  liveFieldErrors: Partial<Record<ProductDraftFieldErrorKey, string>>;
  onFilesChange: (next: File[]) => void;
  onVideoFilesChange: (next: File[]) => void;
  onFileReject: (message: string) => void;
  onPreviewImage: (index: number) => void;
}

export function DraftEvidenceSection({
  form,
  busy,
  reviewRequired,
  files,
  videoFiles,
  totalRegularFilesCount,
  totalVideoFilesCount,
  remainingFileSlots,
  remainingVideoSlots,
  previewItems,
  liveFieldErrors,
  onFilesChange,
  onVideoFilesChange,
  onFileReject,
  onPreviewImage,
}: DraftEvidenceSectionProps) {
  return (
    <section className='draft-form-section' aria-labelledby='draft-section-evidence'>
      <div className='draft-step-header'>
        <div>
          <h2 id='draft-section-evidence'>5. Tài liệu kèm theo</h2>
          <p className='draft-step-subtitle'>
            Đính kèm hình ảnh sản phẩm, tài liệu minh chứng và xác nhận cam kết theo Mẫu 01.
          </p>
        </div>
      </div>

      <div className='draft-step-three-stack'>
        <div className='draft-upload-grid'>
          {/* KHUNG 1: TỐI ĐA 5 FILE ẢNH / PDF (<= 2 MB) */}
          <div className='draft-upload-card'>
            <div className='draft-upload-head'>
              <div className='draft-lookup-title'>
                <FileUp className='size-4' aria-hidden='true' />
                <span>Hình ảnh &amp; tài liệu minh chứng</span>
              </div>
              <span className='attachment-stat-pill is-mono'>
                {totalRegularFilesCount} / {MAX_PRODUCT_FILES} tệp
              </span>
            </div>
            <p className='draft-upload-hint'>
              Hỗ trợ ảnh (<code>JPG</code>, <code>PNG</code>, <code>WEBP</code>, <code>GIF</code>)
              và tài liệu (<code>PDF</code>). Tối đa <strong>{MAX_PRODUCT_FILES} tệp</strong>, mỗi
              tệp không quá <strong>2 MB</strong>.
            </p>

            <FileUpload
              value={files}
              onValueChange={onFilesChange}
              accept={PRODUCT_DOCUMENT_IMAGE_ACCEPT}
              maxFiles={remainingFileSlots}
              maxSize={MAX_PRODUCT_FILE_BYTES}
              multiple
              disabled={busy || reviewRequired || remainingFileSlots === 0}
              onFileValidate={(file) => {
                try {
                  if (isVideoFileName(file.name)) {
                    return 'Vui lòng tải video ở khung Video sản phẩm bên cạnh.';
                  }
                  validateProductFile(file);
                  return null;
                } catch (err) {
                  return messageOf(err);
                }
              }}
              onFileReject={(_file, message) => {
                onFileReject(message);
              }}
            >
              <FileUploadDropzone className='draft-file-dropzone'>
                <div className='draft-file-dropzone-icon'>
                  <Upload className='size-5' aria-hidden='true' />
                </div>
                <div className='grid gap-1'>
                  <p className='draft-file-dropzone-title'>
                    Kéo thả ảnh/PDF vào đây hoặc nhấn để chọn tệp
                  </p>
                  <p className='draft-file-dropzone-sub'>
                    PNG, JPG, WEBP, GIF, PDF (còn trống {remainingFileSlots}/{MAX_PRODUCT_FILES} tệp
                    · tối đa 2 MB/tệp)
                  </p>
                </div>
                <FileUploadTrigger asChild>
                  <Button type='button' variant='secondary' size='sm' className='mt-1'>
                    Chọn tệp ảnh / PDF
                  </Button>
                </FileUploadTrigger>
              </FileUploadDropzone>

              <FileUploadList className='mt-2'>
                {files.map((file, index) => {
                  const filePreviewId = `local-file-${index}-${file.name}-${file.size}`;
                  const previewIdx = previewItems.findIndex((item) => item.id === filePreviewId);
                  return (
                    <FileUploadItem
                      key={`${index}:${file.name}:${file.size}`}
                      value={file}
                      className='draft-file-item'
                    >
                      {previewIdx >= 0 ? (
                        <button
                          type='button'
                          className='cursor-zoom-in rounded border-0 bg-transparent p-0'
                          onClick={() => onPreviewImage(previewIdx)}
                          aria-label={`Xem trước ảnh ${file.name}`}
                        >
                          <FileUploadItemPreview />
                        </button>
                      ) : (
                        <FileUploadItemPreview />
                      )}
                      <FileUploadItemMetadata />
                      <FileUploadItemDelete asChild>
                        <Button type='button' variant='secondary' size='sm'>
                          <Trash2 className='size-3.5' aria-hidden='true' />
                          <span>Xóa</span>
                        </Button>
                      </FileUploadItemDelete>
                    </FileUploadItem>
                  );
                })}
              </FileUploadList>

              {files.length > 1 && (
                <div className='mt-1 flex justify-end'>
                  <FileUploadClear asChild>
                    <Button type='button' variant='secondary' size='sm'>
                      Xóa tất cả tệp mới chọn ({files.length})
                    </Button>
                  </FileUploadClear>
                </div>
              )}
            </FileUpload>
          </div>

          {/* KHUNG 2: TỐI ĐA 1 VIDEO (<= 50 MB) */}
          <div className='draft-upload-card'>
            <div className='draft-upload-head'>
              <div className='draft-lookup-title'>
                <Film className='size-4' aria-hidden='true' />
                <span>Video giới thiệu sản phẩm (tùy chọn)</span>
              </div>
              <span className='attachment-stat-pill is-mono'>
                {totalVideoFilesCount} / {MAX_PRODUCT_VIDEOS} video
              </span>
            </div>
            <p className='draft-upload-hint'>
              Hỗ trợ định dạng video (<code>MP4</code>, <code>WEBM</code>, <code>MOV</code>). Tối đa{' '}
              <strong>{MAX_PRODUCT_VIDEOS} video</strong>, dung lượng không quá{' '}
              <strong>50 MB</strong>.
            </p>

            <FileUpload
              value={videoFiles}
              onValueChange={onVideoFilesChange}
              accept={PRODUCT_VIDEO_ACCEPT}
              maxFiles={remainingVideoSlots}
              maxSize={MAX_PRODUCT_VIDEO_BYTES}
              multiple={false}
              disabled={busy || reviewRequired || remainingVideoSlots === 0}
              onFileValidate={(file) => {
                try {
                  if (!isVideoFileName(file.name)) {
                    return 'Khung này chỉ nhận tệp video (MP4, WebM, MOV).';
                  }
                  validateProductFile(file);
                  return null;
                } catch (err) {
                  return messageOf(err);
                }
              }}
              onFileReject={(_file, message) => {
                onFileReject(message);
              }}
            >
              <FileUploadDropzone className='draft-file-dropzone'>
                <div className='draft-file-dropzone-icon'>
                  <Film className='size-5' aria-hidden='true' />
                </div>
                <div className='grid gap-1'>
                  <p className='draft-file-dropzone-title'>
                    Kéo thả video vào đây hoặc nhấn để chọn video
                  </p>
                  <p className='draft-file-dropzone-sub'>
                    MP4, WEBM, MOV (còn trống {remainingVideoSlots}/{MAX_PRODUCT_VIDEOS} video · tối
                    đa 50 MB)
                  </p>
                </div>
                <FileUploadTrigger asChild>
                  <Button type='button' variant='secondary' size='sm' className='mt-1'>
                    Chọn tệp video
                  </Button>
                </FileUploadTrigger>
              </FileUploadDropzone>

              <FileUploadList className='mt-2'>
                {videoFiles.map((file, index) => (
                  <FileUploadItem
                    key={`${index}:${file.name}:${file.size}`}
                    value={file}
                    className='draft-file-item'
                  >
                    <FileUploadItemPreview />
                    <FileUploadItemMetadata />
                    <FileUploadItemDelete asChild>
                      <Button type='button' variant='secondary' size='sm'>
                        <Trash2 className='size-3.5' aria-hidden='true' />
                        <span>Xóa</span>
                      </Button>
                    </FileUploadItemDelete>
                  </FileUploadItem>
                ))}
              </FileUploadList>
            </FileUpload>
          </div>
        </div>

        <form.Field name='declarationAccepted'>
          {(field: any) => (
            <div
              className={
                field.state.value ? 'draft-declaration-card is-checked' : 'draft-declaration-card'
              }
            >
              <Checkbox
                id='product-draft-declaration'
                className='mt-0.5'
                checked={field.state.value}
                disabled={busy}
                onBlur={field.handleBlur}
                onCheckedChange={(checked) => field.handleChange(checked === true)}
              />
              <div className='draft-declaration-copy'>
                <Label htmlFor='product-draft-declaration' className='cursor-pointer'>
                  Cam đoan những thông tin trong Phiếu đăng ký là đúng sự thật, chúng tôi xin cam
                  kết tuân thủ các quy định về đánh giá, phân hạng sản phẩm OCOP, chịu trách nhiệm
                  trước Hội đồng và pháp luật về Hồ sơ đăng ký đánh giá, phân hạng sản phẩm.{' '}
                  <span className='label-required-mark' aria-hidden='true'>
                    *
                  </span>
                </Label>
                {liveFieldErrors.declarationAccepted && (
                  <p
                    role='alert'
                    className='field-error text-destructive mt-1 text-xs leading-relaxed font-medium'
                  >
                    {liveFieldErrors.declarationAccepted}
                  </p>
                )}
              </div>
            </div>
          )}
        </form.Field>
      </div>
    </section>
  );
}
