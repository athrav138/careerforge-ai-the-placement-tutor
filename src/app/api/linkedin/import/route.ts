import { handleLinkedInImport } from "@/lib/linkedin-import-service";

export async function POST(request: Request): Promise<Response> {
  return handleLinkedInImport(request);
}
