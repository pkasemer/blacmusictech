import { handleSweeperUpload } from "@/server/handlers";

export const dynamic = "force-dynamic";
export const POST = (req: Request) => handleSweeperUpload(req);
