import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { collectUserExportData } from "@/lib/data-export";
import { renderPersonalDataExportPdf } from "@/lib/pdf-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function exportFilename(exportedAt: Date) {
  const stamp = exportedAt.toISOString().slice(0, 10);
  return `CareerForge_Personal_Data_Export_${stamp}.pdf`;
}

export async function GET() {
  const requestId = randomUUID();
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const data = await collectUserExportData(user.id, user.emailVerified);
    const pdf = await renderPersonalDataExportPdf(data);

    const filename = exportFilename(new Date(data.generatedAt));
    const safeName = filename.replace(/[^A-Za-z0-9_.-]/g, "_");
    return new NextResponse(Buffer.from(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "X-Export-Reference": data.exportId,
      },
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "personal_data_export_failed",
        requestId,
        code: (error as { code?: string })?.code ?? "EXPORT_FAILED",
      }),
    );
    return NextResponse.json(
      { error: "Your data export could not be prepared. Please retry." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
