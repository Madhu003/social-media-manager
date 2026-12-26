import { query } from "@/lib/db";
import { handle } from "@/lib/http";
import type { ActivityRow } from "@/lib/types";

export const GET = handle(async () =>
  Response.json(await query<ActivityRow>("SELECT * FROM activity ORDER BY id DESC LIMIT 200")),
);
