import LandingPage from "@/surfaces/website/home-page";
import { pageMetadata, websiteSchema, serializeStructuredData } from "@/modules/seo/metadata";
export const metadata = pageMetadata({
  title: "AI Customer Service for Ecommerce Brands",
  description: "Set up ReplyN website chat to answer product and shipping questions from approved policies, refer returns to your team and draft FAQs for review.",
  path: "/",
});
export default function HomePage() {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(websiteSchema()) }} />
    <LandingPage />
  </>;
}
