import ReportExample from "@/design-system/report-example";
import { pageMetadata } from "@/modules/seo/metadata";
export const metadata = pageMetadata({ title: "运营报表组件演示", privatePage: true });
export default function ReportExamplePage() { return <ReportExample />; }
