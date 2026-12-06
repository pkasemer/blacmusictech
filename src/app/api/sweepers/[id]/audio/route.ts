import { handleSweeperAudio } from "@/server/handlers";

export const dynamic = "force-dynamic";
export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) => handleSweeperAudio(req, (await ctx.params).id);
