import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function apiDenied(status: number, error: string) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}

function unavailable(request: NextRequest) {
  const message = "Anmeldung ist vorübergehend nicht verfügbar.";
  return request.nextUrl.pathname.startsWith("/api/")
    ? apiDenied(503, message)
    : new NextResponse(message, {
      status: 503,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
}

function isPublicRoute(pathname: string) {
  return pathname === "/login"
    || pathname === "/forgot-password"
    || pathname === "/update-password"
    || pathname === "/impressum"
    || pathname === "/datenschutz"
    || pathname === "/installieren"
    || pathname === "/auth/register"
    || pathname === "/auth/callback"
    || pathname === "/sw.js"
    || pathname === "/api/auth/username-login"
    || pathname === "/api/auth/signout";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (request.nextUrl.hostname === "schach-plattform.vercel.app") {
    const canonicalUrl = request.nextUrl.clone();
    canonicalUrl.protocol = "https:";
    canonicalUrl.hostname = "www.chesscage.com";
    canonicalUrl.port = "";
    return NextResponse.redirect(canonicalUrl, 308);
  }

  if (isPublicRoute(pathname)) return NextResponse.next();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    console.error("Anmeldestatus kann ohne Supabase-Konfiguration nicht geprüft werden.");
    return unavailable(request);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  let user;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error && error.name !== "AuthSessionMissingError" && error.status !== 401 && error.status !== 403) {
      throw error;
    }
    user = data.user;
  } catch (error) {
    console.error("Supabase-Anmeldestatus konnte nicht geprüft werden:", error);
    return unavailable(request);
  }

  if (!user) {
    if (pathname.startsWith("/api/")) return apiDenied(401, "Anmeldung erforderlich.");
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)"],
};
