import type { NextApiRequest, NextApiResponse } from "next";
import NextAuth from "next-auth";
import { getAuthOptions } from "@/lib/auth-options";
import { getClientIp } from "@/lib/client-ip";
import { runWithRequestContext } from "@/lib/request-context";

export default function auth(req: NextApiRequest, res: NextApiResponse) {
  return runWithRequestContext({ clientIp: getClientIp(req) }, () => NextAuth(req, res, getAuthOptions()));
}
