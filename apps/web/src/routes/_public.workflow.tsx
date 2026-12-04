import { createFileRoute } from '@tanstack/react-router';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { buildCanonicalUrl } from '../lib/seo';

function WorkflowDiagramPage() {
  return (
    <main className='section'>
      <div className='container space-y-4'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div>
            <h1 className='text-2xl font-semibold tracking-tight'>
              Luồng nghiệp vụ đánh giá & phân hạng sản phẩm OCOP
            </h1>
            <p className='text-muted-foreground text-sm'>
              Sơ đồ tương tác quy trình nộp, duyệt, phân công giám khảo, chấm điểm và công bố kết
              quả.
            </p>
          </div>
          <Button asChild variant='secondary' size='sm'>
            <a href='/luong-nghiep-vu-ocop.html' target='_blank' rel='noreferrer'>
              <ExternalLink className='size-4' aria-hidden='true' />
              Mở toàn màn hình
            </a>
          </Button>
        </div>
        <iframe
          src='/luong-nghiep-vu-ocop.html?hosted=1&theme=light'
          title='Sơ đồ luồng nghiệp vụ đánh giá và phân hạng sản phẩm OCOP'
          className='border-border bg-card h-[calc(100vh-200px)] min-h-[520px] w-full rounded-lg border sm:min-h-[640px]'
        />
      </div>
    </main>
  );
}

export const Route = createFileRoute('/_public/workflow')({
  context: ({ context }) => ({
    requestOrigin: context.requestOrigin,
  }),
  head: ({ match }) => ({
    meta: [
      { title: 'Luồng nghiệp vụ OCOP — OCOP Đánh Giá' },
      {
        name: 'description',
        content:
          'Sơ đồ tương tác luồng nghiệp vụ nộp hồ sơ, xét duyệt, phân công, chấm điểm và công bố kết quả OCOP.',
      },
    ],
    links: [
      {
        rel: 'canonical',
        href: buildCanonicalUrl('/workflow', match.context.requestOrigin),
      },
    ],
  }),
  component: WorkflowDiagramPage,
});
