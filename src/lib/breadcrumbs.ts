const BASE_URL = "https://isi.internationalsovereignty.org";

interface BreadcrumbItem {
  name: string;
  href: string;
}

/**
 * Schema.org BreadcrumbList JSON-LD. Home is added as the first item, so
 * callers pass only the pages below it.
 */
export function generateBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: BASE_URL,
      },
      ...items.map((item, i) => ({
        "@type": "ListItem",
        position: i + 2,
        name: item.name,
        item: `${BASE_URL}${item.href}`,
      })),
    ],
  };
}
