import { generatePlaybookPdf } from "@/lib/tax/playbookPdfGenerator";

/**
 * Serves The US Exemption Certificate Playbook at the public URL referenced by
 * marketing copy and subscribe emails (/The_US_Exemption_Certificate_Playbook.pdf).
 * The PDF is generated from lib/playbookPdfGenerator.ts so it can never go stale.
 */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const bytes = await generatePlaybookPdf();
  return new Response(Buffer.from(bytes) as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="The_US_Exemption_Certificate_Playbook.pdf"',
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
