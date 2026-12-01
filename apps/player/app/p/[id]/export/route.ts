import { attachmentHeader, isExportFormat } from '@scrapeer/core';
import { getExport } from '@/lib/library';

/** GET /p/<id>/export?format=csv|json downloads the album as the CLI would save it. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const format = new URL(request.url).searchParams.get('format') ?? '';
  if (!isExportFormat(format)) {
    return new Response('Unknown format: use csv or json.\n', { status: 400 });
  }
  const outcome = getExport((await params).id, format);
  if (!outcome.ok) return new Response(`${outcome.message}\n`, { status: outcome.status });
  const { file } = outcome;
  return new Response(file.text, {
    headers: {
      'Content-Type': file.mediaType,
      'Content-Disposition': attachmentHeader(file.name),
      'Cache-Control': 'no-store',
    },
  });
}
