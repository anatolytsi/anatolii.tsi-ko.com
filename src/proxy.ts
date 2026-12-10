import { NextFetchEvent, NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest, _event: NextFetchEvent) {
  const response = respond(request);
  // Test deployments ask search engines to stay away. Read per request: the image is built without .env.
  if (process.env.SITE_NOINDEX === '1') response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

function respond(request: NextRequest) {
  // This project does not use Next's remote image optimizer. Keep the endpoint
  // closed: older Next.js releases had unauthenticated RCE vulnerabilities in
  // the image optimization pipeline.
  if (request.nextUrl.pathname === "/_next/image") {
    return new NextResponse("Not Found", { status: 404 });
  }

  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/static|favicon.ico|fonts/).*)'] };
