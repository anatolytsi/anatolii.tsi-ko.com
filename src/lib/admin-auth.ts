import { getServerSession } from "next-auth";
import type { NextApiRequest, NextApiResponse } from "next";
import { getAuthOptions } from "@/lib/auth-options";

export const isAdminRequest = async (req: NextApiRequest, res: NextApiResponse) => {
  const session = await getServerSession(req, res, getAuthOptions());
  return session?.user?.role === "admin";
};

export const hasTrustedOrigin = (req: NextApiRequest) => {
  const requestOrigin = req.headers.origin;
  const configuredUrl = process.env.NEXTAUTH_URL;
  if (!requestOrigin || !configuredUrl) return false;
  try {
    return new URL(requestOrigin).origin === new URL(configuredUrl).origin;
  } catch {
    return false;
  }
};
