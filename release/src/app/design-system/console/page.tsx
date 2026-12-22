import ConsoleExample from "@/design-system/console-example";
import { pageMetadata } from "@/modules/seo/metadata";
export const metadata = pageMetadata({ title: "后台与账单组件演示", privatePage: true });
export default function ConsoleExamplePage() { return <ConsoleExample />; }
