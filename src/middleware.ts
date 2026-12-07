import { NextFetchEvent, NextRequest, NextResponse } from "next/server";

export async function middleware(request: NextRequest, _event: NextFetchEvent) {
  // This project does not use Next's remote image optimizer. Keep the endpoint
  // closed: older Next.js releases had unauthenticated RCE vulnerabilities in
  // the image optimization pipeline.
  if (request.nextUrl.pathname === "/_next/image") {
    return new NextResponse("Not Found", { status: 404 });
  }

  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/static|favicon.ico|fonts/).*)'] };
