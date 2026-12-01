import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/professionals",
          "/professionals/*",
          "/consultants",
          "/consultants/*",
          "/join-as-consultant",
          "/blogs",
          "/blogs/*",
          "/services",
          "/services/*",
          "/about",
          "/contact",
          "/gurugram",
          "/gurugram/*",
        ],
        disallow: [
          "/admin",
          "/admin/*",
          "/dashboard",
          "/dashboard/*",
          "/vendor",
          "/vendor/dashboard",
          "/professional/login",
          "/professional/signup",
          "/consultants/dashboard",
          "/consultants/dashboard/*",
          "/consultants/login",
          "/consultants/register",
          "/consultants/set-password",
          "/login",
          "/signup",
          "/api/*",
        ],
      },
    ],
    sitemap: "https://i-vantage.in/sitemap.xml",
  };
}
